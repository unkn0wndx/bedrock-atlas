package io.github.unkn0wndx.bedrockatlas

import android.os.Environment
import com.getcapacitor.Plugin
import com.getcapacitor.PluginCall
import com.getcapacitor.PluginMethod
import com.getcapacitor.annotation.CapacitorPlugin

/**
 * Las fotos recién tomadas con «Tomar foto» (ADR 0036). La cámara la abre el WebView con un
 * `<input capture>` y Capacitor le da un archivo de la carpeta Pictures de la app: el original, con la
 * ubicación si la cámara la anota. La interfaz guarda su propia copia sin esos datos, así que el
 * original se borra: en cuanto ya no se necesita y, por si la app se cerró antes, cada vez que se abre.
 */
@CapacitorPlugin(name = "CameraPhotos")
class CameraPhotosPlugin : Plugin() {
    override fun load() = deleteOriginals()

    /** Borra los originales: la foto ya se guardó o se descartó. */
    @PluginMethod
    fun clear(call: PluginCall) {
        deleteOriginals()
        call.resolve()
    }

    /** Solo los que crea Capacitor (BridgeWebChromeClient.createImageFile): JPEG_<fecha>_<número>.jpg. */
    private fun deleteOriginals() {
        val folder = context.getExternalFilesDir(Environment.DIRECTORY_PICTURES) ?: return
        folder.listFiles { file -> file.isFile && file.name.startsWith("JPEG_") && file.name.endsWith(".jpg") }?.forEach { it.delete() }
    }
}
