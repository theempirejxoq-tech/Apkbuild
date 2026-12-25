package com.apkbuild

import org.json.JSONObject

data class Project(
    val id: String,
    val name: String,
    val packageId: String,
    val versionName: String = "1.0",
    /** Blockly workspace as JSON; empty for a new project. */
    val blocks: String = "",
) {
    fun toJson(): String = JSONObject()
        .put("format", 1).put("id", id).put("name", name)
        .put("packageId", packageId).put("versionName", versionName).put("blocks", blocks)
        .toString(2)

    companion object {
        private val PACKAGE = Regex("[a-z][a-z0-9_]*(\\.[a-z][a-z0-9_]*)+")
        private val ID = Regex("[A-Za-z0-9-]{1,64}")
        private val RESERVED = ("abstract assert boolean break byte case catch char class const continue " +
            "default do double else enum extends final finally float for goto if implements import " +
            "instanceof int interface long native new package private protected public return short " +
            "static strictfp super switch synchronized this throw throws transient try void volatile " +
            "while true false null").split(" ").toSet()

        /** Returns an error message, or null when the values are valid. */
        fun validate(name: String, packageId: String, versionName: String): String? = when {
            name.isBlank() -> "Enter an app name."
            !PACKAGE.matches(packageId) -> "Package ID must look like com.example.app (lowercase)."
            packageId.split(".").any { it in RESERVED } -> "Package ID contains a reserved Java word."
            versionName.isBlank() -> "Enter a version."
            else -> null
        }

        /** Parses and validates a project file. Imported files are untrusted. */
        fun fromJson(text: String): Project {
            val o = JSONObject(text)
            require(o.getInt("format") == 1) { "Unsupported project format." }
            val p = Project(o.getString("id"), o.getString("name"), o.getString("packageId"), o.getString("versionName"), o.optString("blocks"))
            require(ID.matches(p.id)) { "Invalid project ID." }
            validate(p.name, p.packageId, p.versionName)?.let { throw IllegalArgumentException(it) }
            return p
        }
    }
}
