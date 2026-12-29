package com.uptimesentry.persistence;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;

import java.nio.file.Files;
import java.nio.file.Path;
import java.util.List;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;

import com.uptimesentry.model.MonitoredTarget;

class TargetRepositoryTest {

    private static MonitoredTarget target(String name) {
        return new MonitoredTarget(1, name, "HTTP", "https://example.com", 5, "", List.of(200));
    }

    @Test
    void savesAndLoadsTargets(@TempDir Path dir) throws Exception {
        Path file = dir.resolve("targets.json");
        TargetRepository.saveTargets(List.of(target("Web")), file);
        assertEquals("Web", TargetRepository.loadTargets(file).get(0).getName());
    }

    @Test
    void aFailedSaveLeavesTheOldFileUntouched(@TempDir Path dir) throws Exception {
        Path file = dir.resolve("targets.json");
        TargetRepository.saveTargets(List.of(target("Old")), file);
        // A folder where the temporary file should go makes writing it fail.
        Files.createDirectory(dir.resolve("targets.json.tmp"));
        assertThrows(Exception.class, () -> TargetRepository.saveTargets(List.of(target("New")), file));
        assertEquals("Old", TargetRepository.loadTargets(file).get(0).getName());
    }
}
