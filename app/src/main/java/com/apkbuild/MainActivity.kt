package com.apkbuild

import android.os.Bundle
import android.widget.Toast
import androidx.activity.ComponentActivity
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.compose.setContent
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.unit.dp
import java.io.File

class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        val store = ProjectStore(File(filesDir, "projects"))
        setContent {
            MaterialTheme(if (isSystemInDarkTheme()) darkColorScheme() else lightColorScheme()) {
                Surface(Modifier.fillMaxSize()) { Projects(store) }
            }
        }
    }
}

@Composable
private fun Projects(store: ProjectStore) {
    val context = LocalContext.current
    var blocksId by rememberSaveable { mutableStateOf<String?>(null) }
    var projects by remember { mutableStateOf(store.list()) }
    // null = no dialog, "" = new project, otherwise the ID being edited
    var editing by rememberSaveable { mutableStateOf<String?>(null) }
    var deleting by remember { mutableStateOf<Project?>(null) }
    var exportId by rememberSaveable { mutableStateOf("") }

    fun attempt(action: () -> Unit) {
        runCatching(action).onFailure {
            Toast.makeText(context, "Failed: ${it.message}", Toast.LENGTH_LONG).show()
        }
        projects = store.list()
    }

    val importer = rememberLauncherForActivityResult(ActivityResultContracts.OpenDocument()) { uri ->
        if (uri != null) attempt {
            val bytes = context.contentResolver.openInputStream(uri)!!.use { input ->
                val buffer = ByteArray(4_000_001)
                var size = 0
                while (size < buffer.size) {
                    val n = input.read(buffer, size, buffer.size - size)
                    if (n < 0) break
                    size += n
                }
                require(size < buffer.size) { "Project file is too large." }
                buffer.copyOf(size)
            }
            store.import(bytes.decodeToString())
        }
    }
    val exporter = rememberLauncherForActivityResult(ActivityResultContracts.CreateDocument("application/json")) { uri ->
        if (uri != null) attempt {
            val p = projects.first { it.id == exportId }
            context.contentResolver.openOutputStream(uri, "wt")!!.use { it.write(p.toJson().toByteArray()) }
        }
    }

    val open = projects.firstOrNull { it.id == blocksId }
    if (open != null) {
        BlockEditor(store, open) { projects = store.list(); blocksId = null }
        return
    }

    Column(Modifier.fillMaxSize().padding(16.dp)) {
        Text("apkbuild", style = MaterialTheme.typography.headlineLarge)
        Text("Build Apps. Block by Block.")
        Spacer(Modifier.height(12.dp))
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            Button(onClick = { editing = "" }) { Text("New project") }
            OutlinedButton(onClick = { importer.launch(arrayOf("*/*")) }) { Text("Import") }
        }
        Spacer(Modifier.height(12.dp))
        if (projects.isEmpty()) Text("No projects yet.")
        LazyColumn(verticalArrangement = Arrangement.spacedBy(8.dp)) {
            items(projects, key = { it.id }) { p ->
                Card(Modifier.fillMaxWidth()) {
                    Column(Modifier.padding(12.dp)) {
                        Text(p.name, style = MaterialTheme.typography.titleMedium)
                        Text("${p.packageId} · v${p.versionName}")
                        @OptIn(ExperimentalLayoutApi::class)
                        FlowRow {
                            TextButton(onClick = { blocksId = p.id }) { Text("Blocks") }
                            TextButton(onClick = { editing = p.id }) { Text("Edit") }
                            TextButton(onClick = { attempt { store.duplicate(p) } }) { Text("Copy") }
                            TextButton(onClick = { exportId = p.id; exporter.launch("${p.packageId}.json") }) { Text("Export") }
                            TextButton(onClick = { deleting = p }) { Text("Delete") }
                        }
                    }
                }
            }
        }
    }

    editing?.let { id ->
        val old = projects.firstOrNull { it.id == id }
        var name by rememberSaveable { mutableStateOf(old?.name ?: "") }
        var pkg by rememberSaveable { mutableStateOf(old?.packageId ?: "com.example.app") }
        var version by rememberSaveable { mutableStateOf(old?.versionName ?: "1.0") }
        val error = Project.validate(name, pkg, version)
        AlertDialog(
            onDismissRequest = { editing = null },
            title = { Text(if (old == null) "New project" else "Edit project") },
            text = {
                Column {
                    OutlinedTextField(name, { name = it }, label = { Text("App name") }, singleLine = true)
                    OutlinedTextField(pkg, { pkg = it }, label = { Text("Package ID") }, singleLine = true)
                    OutlinedTextField(version, { version = it }, label = { Text("Version") }, singleLine = true)
                    if (error != null) Text(error, color = MaterialTheme.colorScheme.error)
                }
            },
            confirmButton = {
                TextButton(enabled = error == null, onClick = {
                    attempt {
                        if (old == null) store.create(name, pkg, version)
                        else store.save(old.copy(name = name, packageId = pkg, versionName = version))
                    }
                    editing = null
                }) { Text("Save") }
            },
            dismissButton = { TextButton(onClick = { editing = null }) { Text("Cancel") } },
        )
    }

    deleting?.let { p ->
        AlertDialog(
            onDismissRequest = { deleting = null },
            title = { Text("Delete ${p.name}?") },
            text = { Text("This cannot be undone.") },
            confirmButton = { TextButton(onClick = { attempt { store.delete(p) }; deleting = null }) { Text("Delete") } },
            dismissButton = { TextButton(onClick = { deleting = null }) { Text("Cancel") } },
        )
    }
}
