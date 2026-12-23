package io.github.unkn0wndx.bedrockatlas

import android.app.Activity
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import android.provider.DocumentsContract
import android.provider.DocumentsContract.Document
import android.provider.Settings
import androidx.activity.result.ActivityResult
import com.getcapacitor.JSArray
import com.getcapacitor.JSObject
import com.getcapacitor.Plugin
import com.getcapacitor.PluginCall
import com.getcapacitor.PluginMethod
import com.getcapacitor.annotation.ActivityCallback
import com.getcapacitor.annotation.CapacitorPlugin
import java.io.ByteArrayOutputStream
import java.io.File
import java.io.FileNotFoundException
import java.io.IOException
import java.nio.ByteBuffer
import java.nio.charset.CharacterCodingException
import java.nio.charset.CodingErrorAction
import java.util.UUID
import java.util.concurrent.ExecutorService
import java.util.concurrent.Executors
import org.json.JSONObject

/**
 * Carpeta de sincronización (ADR 0009, docs/android.md) con el Storage Access Framework de Android:
 * elegir una carpeta con el selector del sistema y guardar el permiso, y listar, leer y escribir
 * archivos en ella. Sirve con cualquier proveedor que aparezca en el selector (el almacenamiento
 * del teléfono, OneDrive, Google Drive...). La lógica de qué leer y qué escribir está en JS
 * (platform/mobile/sync.mjs); aquí solo están las operaciones.
 *
 * Todo lo que toca archivos corre en un hilo aparte, una operación a la vez y en orden: un
 * proveedor en la nube puede tardar en bajar un archivo y eso no debe trabar la app.
 *
 * Errores: `code` NO_ACCESS (no hay permiso para la carpeta), NOT_FOUND, TOO_LARGE, NOT_TEXT, IO.
 */
@CapacitorPlugin(name = "FolderAccess")
class FolderAccessPlugin : Plugin() {
    private val io: ExecutorService = Executors.newSingleThreadExecutor()

    private class Child(
        val documentId: String,
        val name: String,
        val size: Long,
        val lastModified: Long,
        val flags: Int,
        val isDirectory: Boolean,
    )

    // ---------------------------------------------------------------- id del dispositivo

    /** { id, name }: el id de este teléfono para la sincronización y un nombre para mostrar. */
    @PluginMethod
    fun device(call: PluginCall) {
        io.execute {
            try {
                val out = JSObject()
                out.put("id", deviceId())
                out.put("name", deviceName())
                call.resolve(out)
            } catch (e: Exception) {
                call.reject("No se pudo leer el id de este teléfono: ${e.message}", "IO")
            }
        }
    }

    /**
     * Vive en noBackupFilesDir, fuera de la base: restaurar una copia de la base no lo cambia, y la
     * copia de seguridad de Android no lo lleva a otro teléfono (dos teléfonos con el mismo id se
     * pisarían el archivo). Si se borra o se daña, se crea otro: el teléfono cuenta como uno nuevo.
     */
    private fun deviceId(): String {
        val file = File(context.noBackupFilesDir, DEVICE_FILE)
        try {
            val id = JSONObject(file.readText()).optString("deviceId")
            if (UUID_RE.matches(id)) return id
        } catch (_: Exception) {
            // no existe o está dañado
        }
        val id = UUID.randomUUID().toString()
        val text = JSONObject().put("deviceId", id).toString(2) + "\n"
        val tmp = File(file.path + ".tmp")
        tmp.writeText(text)
        if (!tmp.renameTo(file)) {
            file.writeText(text)
            tmp.delete()
        }
        return id
    }

    private fun deviceName(): String {
        val name = try {
            Settings.Global.getString(context.contentResolver, Settings.Global.DEVICE_NAME)
        } catch (_: Exception) {
            null
        }
        return name?.trim()?.takeIf { it.isNotEmpty() } ?: Build.MODEL?.trim()?.takeIf { it.isNotEmpty() } ?: "Teléfono"
    }

    // ---------------------------------------------------------------- elegir la carpeta

    /** Abre el selector de carpetas del sistema. Resuelve { uri } (null si se canceló) y guarda el permiso. */
    @PluginMethod
    fun pickFolder(call: PluginCall) {
        val intent = Intent(Intent.ACTION_OPEN_DOCUMENT_TREE).addFlags(
            Intent.FLAG_GRANT_READ_URI_PERMISSION or
                Intent.FLAG_GRANT_WRITE_URI_PERMISSION or
                Intent.FLAG_GRANT_PERSISTABLE_URI_PERMISSION or
                Intent.FLAG_GRANT_PREFIX_URI_PERMISSION,
        )
        try {
            startActivityForResult(call, intent, "folderPicked")
        } catch (e: Exception) {
            call.reject("No se pudo abrir el selector de carpetas: ${e.message}", "IO")
        }
    }

    @ActivityCallback
    fun folderPicked(call: PluginCall?, result: ActivityResult) {
        if (call == null) return
        val uri = result.data?.data
        val out = JSObject()
        if (result.resultCode != Activity.RESULT_OK || uri == null) {
            out.put("uri", JSONObject.NULL)
            call.resolve(out)
            return
        }
        try {
            context.contentResolver.takePersistableUriPermission(uri, READ_WRITE)
        } catch (e: SecurityException) {
            call.reject("Android no dejó guardar el permiso para esa carpeta. Elige otra.", "NO_ACCESS")
            return
        }
        out.put("uri", uri.toString())
        call.resolve(out)
    }

    /** { access }: ¿sigue guardado el permiso de lectura y escritura? (Se pierde si se desinstala el proveedor.) */
    @PluginMethod
    fun hasAccess(call: PluginCall) {
        val tree = treeUri(call) ?: return
        val out = JSObject()
        out.put("access", hasPermission(tree))
        call.resolve(out)
    }

    /** Suelta el permiso de una carpeta que ya no se usa (Android limita cuántos guarda cada app). */
    @PluginMethod
    fun releaseAccess(call: PluginCall) {
        val tree = treeUri(call) ?: return
        try {
            if (hasPermission(tree)) context.contentResolver.releasePersistableUriPermission(tree, READ_WRITE)
        } catch (_: SecurityException) {
            // ya no estaba
        }
        call.resolve()
    }

    /** { name, documentId, authority, provider }: para mostrar la carpeta en Ajustes. */
    @PluginMethod
    fun describe(call: PluginCall) {
        val tree = treeUri(call) ?: return
        io.execute {
            val out = JSObject()
            val docId = DocumentsContract.getTreeDocumentId(tree)
            out.put("documentId", docId)
            out.put("authority", tree.authority)
            try {
                describeDocument(DocumentsContract.buildDocumentUriUsingTree(tree, docId))?.let { out.put("name", it.name) }
            } catch (_: Exception) {
                // sin conexión o sin permiso: se muestra lo que se sabe
            }
            providerLabel(tree.authority)?.let { out.put("provider", it) }
            call.resolve(out)
        }
    }

    // ---------------------------------------------------------------- archivos

    /** { files: [{ name, size, lastModified }] }: los archivos (no las carpetas) de la carpeta. */
    @PluginMethod
    fun listFiles(call: PluginCall) {
        val tree = accessibleTree(call) ?: return
        io.execute {
            try {
                val files = JSArray()
                for (c in children(tree)) {
                    if (c.isDirectory) continue
                    val f = JSObject()
                    f.put("name", c.name)
                    f.put("size", c.size)
                    f.put("lastModified", c.lastModified)
                    files.put(f)
                }
                val out = JSObject()
                out.put("files", files)
                call.resolve(out)
            } catch (e: Exception) {
                fail(call, e)
            }
        }
    }

    /** { text }: el archivo completo como texto UTF-8. */
    @PluginMethod
    fun readFile(call: PluginCall) {
        val tree = accessibleTree(call) ?: return
        val name = fileName(call) ?: return
        io.execute {
            try {
                val child = find(tree, name)
                if (child == null) {
                    call.reject("No está el archivo $name.", "NOT_FOUND")
                    return@execute
                }
                if (child.size > MAX_BYTES) {
                    call.reject("El archivo es demasiado grande.", "TOO_LARGE")
                    return@execute
                }
                val bytes = readBytes(DocumentsContract.buildDocumentUriUsingTree(tree, child.documentId))
                if (bytes == null) {
                    call.reject("El archivo es demasiado grande.", "TOO_LARGE")
                    return@execute
                }
                val text = try {
                    Charsets.UTF_8.newDecoder()
                        .onMalformedInput(CodingErrorAction.REPORT)
                        .onUnmappableCharacter(CodingErrorAction.REPORT)
                        .decode(ByteBuffer.wrap(bytes))
                        .toString()
                } catch (e: CharacterCodingException) {
                    call.reject("El archivo está dañado (no es texto).", "NOT_TEXT")
                    return@execute
                }
                val out = JSObject()
                out.put("text", text)
                call.resolve(out)
            } catch (e: Exception) {
                fail(call, e)
            }
        }
    }

    /**
     * { size, mode }: escribe el archivo completo (lo crea si no está).
     *
     * Si la carpeta deja renombrar, escribe `<nombre>.tmp`, borra el anterior y renombra: el
     * archivo nunca queda a medias, a lo más falta un momento (mode "rename"). Si no (algunos
     * proveedores en la nube no renombran), lo reescribe encima con "wt" (mode "truncate"): si
     * otro dispositivo lo lee justo a medias, lo salta y lo vuelve a leer en la próxima vuelta.
     */
    @PluginMethod
    fun writeFile(call: PluginCall) {
        val tree = accessibleTree(call) ?: return
        val name = fileName(call) ?: return
        val text = call.getString("text")
        if (text == null) {
            call.reject("Falta el texto del archivo.", "IO")
            return
        }
        io.execute {
            try {
                val bytes = text.toByteArray(Charsets.UTF_8)
                val mode = write(tree, name, bytes)
                val out = JSObject()
                out.put("size", bytes.size)
                out.put("mode", mode)
                call.resolve(out)
            } catch (e: Exception) {
                fail(call, e)
            }
        }
    }

    private fun write(tree: Uri, name: String, bytes: ByteArray): String {
        val resolver = context.contentResolver
        val parent = DocumentsContract.buildDocumentUriUsingTree(tree, DocumentsContract.getTreeDocumentId(tree))
        val tmpName = "$name.tmp"
        val existing = children(tree)
        // Un .tmp que quedó de una vez anterior (la app se cerró a medias) se borra.
        for (c in existing) if (c.name == tmpName) deleteQuietly(DocumentsContract.buildDocumentUriUsingTree(tree, c.documentId))
        val target = existing.filter { it.name == name && !it.isDirectory }.maxByOrNull { it.lastModified }

        val tmpUri = try {
            DocumentsContract.createDocument(resolver, parent, "application/octet-stream", tmpName)
        } catch (_: Exception) {
            null
        }
        if (tmpUri != null) {
            val tmp = describeDocument(tmpUri)
            val canRename = tmp != null && tmp.name == tmpName && (tmp.flags and Document.FLAG_SUPPORTS_RENAME) != 0
            val canDelete = target == null || (target.flags and Document.FLAG_SUPPORTS_DELETE) != 0
            if (canRename && canDelete) {
                writeBytes(tmpUri, bytes)
                if (target != null) DocumentsContract.deleteDocument(resolver, DocumentsContract.buildDocumentUriUsingTree(tree, target.documentId))
                val renamed = try {
                    DocumentsContract.renameDocument(resolver, tmpUri, name)
                } catch (_: Exception) {
                    null
                }
                val after = (renamed ?: tmpUri).let { uri -> runCatching { describeDocument(uri) }.getOrNull()?.let { uri to it } }
                if (after != null && after.second.name == name) return "rename"
                // No se renombró como se esperaba: se escribe directo y se borra lo que quedó.
                after?.let { deleteQuietly(it.first) }
                return truncateWrite(tree, parent, name, bytes)
            }
            deleteQuietly(tmpUri)
        }
        return truncateWrite(tree, parent, name, bytes)
    }

    private fun truncateWrite(tree: Uri, parent: Uri, name: String, bytes: ByteArray): String {
        val target = find(tree, name)
        val uri = if (target != null) {
            DocumentsContract.buildDocumentUriUsingTree(tree, target.documentId)
        } else {
            val created = DocumentsContract.createDocument(context.contentResolver, parent, "application/json", name)
                ?: throw IOException("No se pudo crear $name en la carpeta.")
            val got = describeDocument(created)?.name
            if (got != null && got != name) {
                deleteQuietly(created)
                throw IOException("La carpeta le cambió el nombre al archivo ($got). Elige otra carpeta.")
            }
            created
        }
        writeBytes(uri, bytes)
        return "truncate"
    }

    // ---------------------------------------------------------------- ayudas

    private fun children(tree: Uri): List<Child> {
        val uri = DocumentsContract.buildChildDocumentsUriUsingTree(tree, DocumentsContract.getTreeDocumentId(tree))
        val columns = arrayOf(
            Document.COLUMN_DOCUMENT_ID,
            Document.COLUMN_DISPLAY_NAME,
            Document.COLUMN_SIZE,
            Document.COLUMN_LAST_MODIFIED,
            Document.COLUMN_FLAGS,
            Document.COLUMN_MIME_TYPE,
        )
        val out = ArrayList<Child>()
        val cursor = context.contentResolver.query(uri, columns, null, null, null) ?: throw IOException("La carpeta no respondió.")
        cursor.use { c ->
            while (c.moveToNext()) {
                val id = c.getString(0) ?: continue
                out.add(
                    Child(
                        documentId = id,
                        name = c.getString(1) ?: "",
                        size = if (c.isNull(2)) 0L else c.getLong(2),
                        lastModified = if (c.isNull(3)) 0L else c.getLong(3),
                        flags = if (c.isNull(4)) 0 else c.getInt(4),
                        isDirectory = c.getString(5) == Document.MIME_TYPE_DIR,
                    ),
                )
            }
        }
        return out
    }

    private fun find(tree: Uri, name: String): Child? = children(tree).filter { it.name == name && !it.isDirectory }.maxByOrNull { it.lastModified }

    private fun describeDocument(uri: Uri): Child? {
        val columns = arrayOf(Document.COLUMN_DOCUMENT_ID, Document.COLUMN_DISPLAY_NAME, Document.COLUMN_FLAGS, Document.COLUMN_MIME_TYPE)
        context.contentResolver.query(uri, columns, null, null, null)?.use { c ->
            if (c.moveToFirst()) {
                return Child(
                    documentId = c.getString(0) ?: "",
                    name = c.getString(1) ?: "",
                    size = 0L,
                    lastModified = 0L,
                    flags = if (c.isNull(2)) 0 else c.getInt(2),
                    isDirectory = c.getString(3) == Document.MIME_TYPE_DIR,
                )
            }
        }
        return null
    }

    /** Lee todo el archivo, o null si pasa de MAX_BYTES. */
    private fun readBytes(uri: Uri): ByteArray? {
        val input = context.contentResolver.openInputStream(uri) ?: throw FileNotFoundException("No se pudo abrir el archivo.")
        input.use { stream ->
            val out = ByteArrayOutputStream()
            val buffer = ByteArray(64 * 1024)
            var total = 0L
            while (true) {
                val n = stream.read(buffer)
                if (n < 0) break
                total += n
                if (total > MAX_BYTES) return null
                out.write(buffer, 0, n)
            }
            return out.toByteArray()
        }
    }

    private fun writeBytes(uri: Uri, bytes: ByteArray) {
        val resolver = context.contentResolver
        // "wt" vacía el archivo antes de escribir. Algunos proveedores no lo aceptan; entonces "w".
        val output = try {
            resolver.openOutputStream(uri, "wt")
        } catch (_: IllegalArgumentException) {
            null
        } catch (_: UnsupportedOperationException) {
            null
        } ?: resolver.openOutputStream(uri, "w") ?: throw IOException("No se pudo abrir el archivo para escribir.")
        output.use {
            it.write(bytes)
            it.flush()
        }
    }

    private fun deleteQuietly(uri: Uri) {
        try {
            DocumentsContract.deleteDocument(context.contentResolver, uri)
        } catch (_: Exception) {
            // se vuelve a intentar la próxima vez
        }
    }

    private fun hasPermission(tree: Uri): Boolean =
        context.contentResolver.persistedUriPermissions.any { it.uri == tree && it.isReadPermission && it.isWritePermission }

    private fun treeUri(call: PluginCall): Uri? {
        val text = call.getString("uri")
        val uri = if (text != null && text.startsWith("content://")) Uri.parse(text) else null
        if (uri == null || !DocumentsContract.isTreeUri(uri)) {
            call.reject("Falta la carpeta de sincronización.", "NO_ACCESS")
            return null
        }
        return uri
    }

    private fun accessibleTree(call: PluginCall): Uri? {
        val tree = treeUri(call) ?: return null
        if (!hasPermission(tree)) {
            call.reject("Bedrock Atlas ya no tiene permiso para usar la carpeta. Elígela otra vez.", "NO_ACCESS")
            return null
        }
        return tree
    }

    private fun fileName(call: PluginCall): String? {
        val name = call.getString("name")
        if (name == null || !NAME_RE.matches(name)) {
            call.reject("Nombre de archivo no válido.", "IO")
            return null
        }
        return name
    }

    private fun providerLabel(authority: String?): String? {
        if (authority == null) return null
        if (authority == EXTERNAL_STORAGE) return "Teléfono"
        return try {
            val pm = context.packageManager
            val info = if (Build.VERSION.SDK_INT >= 33) {
                pm.resolveContentProvider(authority, PackageManager.ComponentInfoFlags.of(0))
            } else {
                @Suppress("DEPRECATION")
                pm.resolveContentProvider(authority, 0)
            }
            info?.loadLabel(pm)?.toString()?.trim()?.takeIf { it.isNotEmpty() }
        } catch (_: Exception) {
            null
        }
    }

    private fun fail(call: PluginCall, e: Exception) {
        when (e) {
            is SecurityException -> call.reject("Bedrock Atlas ya no tiene permiso para usar la carpeta. Elígela otra vez.", "NO_ACCESS")
            is FileNotFoundException -> call.reject("No se encontró el archivo o la carpeta.", "NOT_FOUND")
            else -> call.reject(e.message ?: e.javaClass.simpleName, "IO")
        }
    }

    override fun handleOnDestroy() {
        io.shutdown()
        super.handleOnDestroy()
    }

    private companion object {
        const val DEVICE_FILE = "atlas-device.json"
        const val MAX_BYTES = 64L * 1024 * 1024
        const val EXTERNAL_STORAGE = "com.android.externalstorage.documents"
        const val READ_WRITE = Intent.FLAG_GRANT_READ_URI_PERMISSION or Intent.FLAG_GRANT_WRITE_URI_PERMISSION
        val UUID_RE = Regex("^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$")
        val NAME_RE = Regex("^[A-Za-z0-9._-]{1,200}$")
    }
}
