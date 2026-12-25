package com.apkbuild

import java.io.File
import java.nio.file.Files
import java.nio.file.StandardCopyOption
import java.util.UUID

class ProjectStore(private val dir: File) {
    fun list(): List<Project> =
        dir.listFiles { f -> f.extension == "json" }.orEmpty()
            .mapNotNull { runCatching { Project.fromJson(it.readText()) }.getOrNull() }
            .sortedBy { it.name.lowercase() }

    /** Writes to a temp file first so a crash cannot leave a half-written project. */
    @Synchronized
    fun save(project: Project) {
        dir.mkdirs()
        val tmp = File(dir, "${project.id}.tmp")
        tmp.writeText(project.toJson())
        Files.move(tmp.toPath(), File(dir, "${project.id}.json").toPath(), StandardCopyOption.REPLACE_EXISTING)
    }

    fun create(name: String, packageId: String, versionName: String) =
        Project(UUID.randomUUID().toString(), name, packageId, versionName).also(::save)

    fun duplicate(p: Project) = create("${p.name} copy", p.packageId, p.versionName).copy(blocks = p.blocks).also(::save)

    fun delete(p: Project) {
        File(dir, "${p.id}.json").delete()
    }

    /** An import always gets a new ID, so it never overwrites an existing project. */
    fun import(text: String): Project {
        val p = Project.fromJson(text)
        return create(p.name, p.packageId, p.versionName).copy(blocks = p.blocks).also(::save)
    }
}
