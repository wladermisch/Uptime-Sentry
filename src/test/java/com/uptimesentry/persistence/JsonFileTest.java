package com.uptimesentry.persistence;

import static org.junit.jupiter.api.Assertions.assertEquals;

import java.nio.file.Files;
import java.nio.file.Path;
import java.util.List;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;

import com.google.gson.reflect.TypeToken;

class JsonFileTest {

    @Test
    void anUnreadableFileIsKeptBeforeTheDefaultsTakeItsPlace(@TempDir Path dir) throws Exception {
        Path file = dir.resolve("webhooks.json");
        Files.writeString(file, "[\"half a fi");
        List<String> read = JsonFile.read(file, new TypeToken<List<String>>() { }.getType(), () -> List.of());
        assertEquals(List.of(), read);
        JsonFile.write(file, read);
        assertEquals("[\"half a fi", Files.readString(dir.resolve("webhooks.json.unreadable")));
    }
}
