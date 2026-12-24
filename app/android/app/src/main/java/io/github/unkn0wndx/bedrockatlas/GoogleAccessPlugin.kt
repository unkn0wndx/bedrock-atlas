package io.github.unkn0wndx.bedrockatlas

import android.app.Activity
import androidx.activity.result.ActivityResultLauncher
import androidx.activity.result.IntentSenderRequest
import androidx.activity.result.contract.ActivityResultContracts.StartIntentSenderForResult
import com.getcapacitor.JSObject
import com.getcapacitor.Plugin
import com.getcapacitor.PluginCall
import com.getcapacitor.PluginMethod
import com.getcapacitor.annotation.CapacitorPlugin
import com.google.android.gms.auth.api.identity.AuthorizationRequest
import com.google.android.gms.auth.api.identity.AuthorizationResult
import com.google.android.gms.auth.api.identity.ClearTokenRequest
import com.google.android.gms.auth.api.identity.Identity
import com.google.android.gms.common.ConnectionResult
import com.google.android.gms.common.GoogleApiAvailability
import com.google.android.gms.common.api.ApiException
import com.google.android.gms.common.api.CommonStatusCodes
import com.google.android.gms.common.api.Scope

/**
 * Permiso para la carpeta oculta de la app en el Google Drive del usuario (ADR 0019), con los
 * servicios de Google del teléfono. Solo da el acceso, que dura una hora y no se guarda aquí:
 * leer y escribir lo hace JS (core/sync/google-drive.mjs).
 *
 * El teléfono reconoce la app por su id y su firma (el cliente de Android del proyecto de Google):
 * no hay ninguna credencial en el código.
 *
 * Errores: `code` NEEDS_CONSENT (hay que tocar «Conectar con Google»), CANCELLED, UNAVAILABLE (sin
 * servicios de Google), OFFLINE, BUSY (la ventana de Google ya está abierta), GOOGLE (lo demás, con el
 * detalle en el mensaje). Lo que ve el usuario, en su idioma, sale del código en app/mobile/google-access.mjs.
 */
@CapacitorPlugin(name = "GoogleAccess")
class GoogleAccessPlugin : Plugin() {
    private lateinit var consent: ActivityResultLauncher<IntentSenderRequest>

    /** La llamada que espera a que el usuario elija su cuenta y acepte. */
    private var waiting: PluginCall? = null

    override fun load() {
        consent = bridge.registerForActivityResult(StartIntentSenderForResult()) { result ->
            val call = waiting ?: return@registerForActivityResult
            waiting = null
            if (result.resultCode != Activity.RESULT_OK && result.data == null) {
                call.reject("No se dio el permiso.", "CANCELLED")
                return@registerForActivityResult
            }
            try {
                finish(call, Identity.getAuthorizationClient(activity).getAuthorizationResultFromIntent(result.data))
            } catch (e: Exception) {
                fail(call, e)
            }
        }
    }

    /** { available }: ¿el teléfono tiene los servicios de Google? */
    @PluginMethod
    fun available(call: PluginCall) {
        val status = GoogleApiAvailability.getInstance().isGooglePlayServicesAvailable(context)
        call.resolve(JSObject().put("available", status == ConnectionResult.SUCCESS))
    }

    /**
     * { token }: el acceso. Con `ask` abre la ventana de Google si todavía no hay permiso; sin `ask`
     * nunca muestra nada y falla con NEEDS_CONSENT.
     */
    @PluginMethod
    fun authorize(call: PluginCall) {
        val ask = call.getBoolean("ask", false) == true
        val request = AuthorizationRequest.builder().setRequestedScopes(listOf(Scope(DRIVE_APPDATA))).build()
        Identity.getAuthorizationClient(activity)
            .authorize(request)
            .addOnSuccessListener { result ->
                val pending = result.pendingIntent
                when {
                    !result.hasResolution() || pending == null -> finish(call, result)
                    !ask -> call.reject("Falta dar el permiso.", "NEEDS_CONSENT")
                    waiting != null -> call.reject("La ventana de Google ya está abierta.", "BUSY")
                    else -> {
                        waiting = call
                        try {
                            consent.launch(IntentSenderRequest.Builder(pending.intentSender).build())
                        } catch (e: Exception) {
                            waiting = null
                            fail(call, e)
                        }
                    }
                }
            }
            .addOnFailureListener { fail(call, it) }
    }

    /** Olvida un acceso que Google ya no aceptó, para que el siguiente sea nuevo. */
    @PluginMethod
    fun clearToken(call: PluginCall) {
        val token = call.getString("token")
        if (token.isNullOrEmpty()) {
            call.resolve()
            return
        }
        Identity.getAuthorizationClient(activity)
            .clearToken(ClearTokenRequest.builder().setToken(token).build())
            .addOnCompleteListener { call.resolve() }
    }

    private fun finish(call: PluginCall, result: AuthorizationResult) {
        val token = result.accessToken
        if (token.isNullOrEmpty() || DRIVE_APPDATA !in result.grantedScopes) {
            call.reject("Falta dar el permiso.", "NEEDS_CONSENT")
            return
        }
        call.resolve(JSObject().put("token", token))
    }

    private fun fail(call: PluginCall, error: Exception) {
        val status = (error as? ApiException)?.statusCode
        val code = when (status) {
            CommonStatusCodes.CANCELED -> "CANCELLED"
            CommonStatusCodes.NETWORK_ERROR, CommonStatusCodes.TIMEOUT -> "OFFLINE"
            CommonStatusCodes.SIGN_IN_REQUIRED, CommonStatusCodes.RESOLUTION_REQUIRED -> "NEEDS_CONSENT"
            CommonStatusCodes.API_NOT_CONNECTED, CommonStatusCodes.SERVICE_VERSION_UPDATE_REQUIRED -> "UNAVAILABLE"
            else -> "GOOGLE"
        }
        call.reject(listOfNotNull((status ?: error.javaClass.simpleName).toString(), error.message).joinToString(": "), code)
    }

    private companion object {
        const val DRIVE_APPDATA = "https://www.googleapis.com/auth/drive.appdata"
    }
}
