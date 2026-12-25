package com.apkbuild

import android.annotation.SuppressLint
import android.webkit.JavascriptInterface
import android.webkit.WebChromeClient
import android.webkit.WebView
import android.widget.Toast
import androidx.activity.compose.BackHandler
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.safeDrawingPadding
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.viewinterop.AndroidView

@SuppressLint("SetJavaScriptEnabled")
@Composable
fun BlockEditor(store: ProjectStore, project: Project, onClose: () -> Unit) {
    BackHandler(onBack = onClose)
    AndroidView(
        modifier = Modifier.fillMaxSize().safeDrawingPadding(),
        factory = { context ->
            WebView(context).apply {
                settings.javaScriptEnabled = true
                // Only bundled files are loaded; the page never needs the network.
                settings.blockNetworkLoads = true
                webChromeClient = WebChromeClient() // enables Blockly's name prompts
                addJavascriptInterface(object {
                    private var current = project

                    @JavascriptInterface
                    fun load(): String = current.blocks

                    @JavascriptInterface
                    fun save(blocks: String) {
                        current = current.copy(blocks = blocks)
                        runCatching { store.save(current) }.onFailure {
                            post { Toast.makeText(context, "Save failed: ${it.message}", Toast.LENGTH_LONG).show() }
                        }
                    }

                    @JavascriptInterface
                    fun close() {
                        post { onClose() }
                    }
                }, "Android")
                loadUrl("file:///android_asset/editor.html")
            }
        },
        onRelease = { it.destroy() },
    )
}
