package com.apkbuild

import org.junit.Assert.*
import org.junit.Rule
import org.junit.Test
import org.junit.rules.TemporaryFolder

class ProjectStoreTest {
    @get:Rule val tmp = TemporaryFolder()

    @Test fun saveReloadDuplicateDelete() {
        val store = ProjectStore(tmp.root)
        val p = store.create("Demo", "com.example.demo", "1.0")
        store.save(p.copy(name = "Renamed"))
        assertEquals("Renamed", ProjectStore(tmp.root).list().single().name)
        val copy = store.duplicate(p)
        store.delete(p)
        assertEquals(listOf(copy), store.list())
    }

    @Test fun importGetsNewId() {
        val store = ProjectStore(tmp.root)
        val p = store.create("Demo", "com.example.demo", "1.0")
        assertNotEquals(p.id, store.import(p.toJson()).id)
        assertEquals(2, store.list().size)
    }

    @Test fun rejectsBadInput() {
        assertNotNull(Project.validate("A", "nodots", "1"))
        assertNotNull(Project.validate("A", "com.class.app", "1"))
        val bad = Project("../x", "A", "com.a.b").toJson()
        assertThrows(IllegalArgumentException::class.java) { Project.fromJson(bad) }
    }
}
