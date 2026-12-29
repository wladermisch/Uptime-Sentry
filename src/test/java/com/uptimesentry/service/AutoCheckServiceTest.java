package com.uptimesentry.service;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.io.IOException;
import java.net.InetAddress;
import java.net.ServerSocket;
import java.util.ArrayList;
import java.util.List;

import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import com.uptimesentry.model.CheckResult;
import com.uptimesentry.model.MaintenanceWindow;
import com.uptimesentry.model.MonitoredTarget;
import com.uptimesentry.persistence.AppData;
import com.uptimesentry.persistence.HistoryRepository;

/** Alert rules and scheduling, against a port on this computer that the test opens and closes. */
class AutoCheckServiceTest {

    private final List<MonitoredTarget> targets = new ArrayList<>();
    private final AutoCheckService service = new AutoCheckService(targets, 60, null);
    private ServerSocket server;
    private int port;

    @BeforeEach
    void open() throws IOException {
        HistoryRepository.clearHistory();
        AppData.clearAll();
        listen(0);
    }

    @AfterEach
    void close() throws IOException {
        service.stopAutoChecks();
        server.close();
    }

    private void listen(int onPort) throws IOException {
        server = new ServerSocket(onPort, 50, InetAddress.getLoopbackAddress());
        port = server.getLocalPort();
    }

    private MonitoredTarget tcp(int id, int failuresBeforeAlert) {
        MonitoredTarget t = new MonitoredTarget(id, "T" + id, "TCP", "127.0.0.1", 1, "", List.of(), failuresBeforeAlert);
        t.setPort(port);
        return t;
    }

    /** Runs one cycle and returns the alert the newest check set off, or null. */
    private String cycle() {
        service.runAutoCheckCycle();
        return HistoryRepository.loadHistory().get(0).getAlert();
    }

    private static boolean within(long ms, java.util.function.BooleanSupplier done) throws InterruptedException {
        long end = System.currentTimeMillis() + ms;
        while (!done.getAsBoolean()) {
            if (System.currentTimeMillis() > end) return false;
            Thread.sleep(20);
        }
        return true;
    }

    @Test
    void alertsOnceAfterTheFailureLimitAndOnceOnRecovery() throws IOException {
        targets.add(tcp(1, 2));
        assertNull(cycle());
        server.close();
        assertNull(cycle(), "one failure is below the limit of two");
        assertEquals("DOWN", cycle());
        assertNull(cycle(), "a target that stays down is not reported again");
        listen(port);
        assertEquals("UP", cycle());
        assertNull(cycle());
    }

    @Test
    void aBlipBelowTheLimitStaysSilent() throws IOException {
        targets.add(tcp(1, 2));
        cycle();
        server.close();
        assertNull(cycle());
        listen(port);
        assertNull(cycle());
    }

    @Test
    void maintenanceRecordsButDoesNotAlert() throws IOException {
        targets.add(tcp(1, 1));
        MaintenanceWindow w = new MaintenanceWindow();
        w.start = "2000-01-01T00:00";
        w.end = "2999-01-01T00:00";
        AppData.saveMaintenance(List.of(w));
        server.close();
        assertNull(cycle());
        assertTrue(HistoryRepository.loadHistory().get(0).inMaintenance());
        AppData.saveMaintenance(List.of());
        assertEquals("DOWN", cycle(), "still down when the window ends, so it is reported then");
    }

    @Test
    void pausedTargetsAreNotChecked() {
        MonitoredTarget t = tcp(1, 1);
        t.setPaused(true);
        targets.add(t);
        service.runAutoCheckCycle();
        assertTrue(HistoryRepository.loadHistory().isEmpty());
    }

    @Test
    void aNewTargetDoesNotInheritTheStateOfARemovedOneWithTheSameId() throws IOException {
        targets.add(tcp(1, 1));
        int closedPort = port;
        server.close();
        assertEquals("DOWN", cycle());
        listen(0);
        if (port == closedPort) listen(0);
        targets.clear();
        targets.add(tcp(1, 1));
        assertNull(cycle(), "the new target never was down, so it did not recover");
    }

    @Test
    void theFirstCheckRunsRightAfterStarting() throws InterruptedException {
        targets.add(tcp(1, 1));
        for (int i = 0; i < 20; i++) {
            HistoryRepository.clearHistory();
            service.startAutoChecks();
            assertTrue(within(2000, () -> !HistoryRepository.loadHistory().isEmpty()), "no check after start, attempt " + i);
            service.stopAutoChecks();
            Thread.sleep(20);
        }
    }

    @Test
    void aShorterIntervalAppliesWhileRunning() throws InterruptedException {
        targets.add(tcp(1, 1));
        service.startAutoChecks();
        assertTrue(within(2000, () -> !HistoryRepository.loadHistory().isEmpty()));
        service.setIntervalSeconds(1);
        assertTrue(within(4000, () -> HistoryRepository.loadHistory().size() >= 3), "checks still run at the old interval");
    }

    @Test
    void aCycleWaitsForWhoeverIsEditingTheTargetList() throws InterruptedException {
        targets.add(tcp(1, 1));
        Thread cycle = new Thread(service::runAutoCheckCycle);
        synchronized (targets) {
            cycle.start();
            cycle.join(500);
            assertTrue(cycle.isAlive(), "the cycle read the list while it was locked for editing");
        }
        cycle.join(5000);
        assertFalse(cycle.isAlive());
        List<CheckResult> history = HistoryRepository.loadHistory();
        assertEquals(1, history.size());
    }
}
