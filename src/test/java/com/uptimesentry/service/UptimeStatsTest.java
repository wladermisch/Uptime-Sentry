package com.uptimesentry.service;

import static org.junit.jupiter.api.Assertions.assertEquals;

import java.time.LocalDateTime;
import java.util.List;

import org.junit.jupiter.api.Test;

import com.uptimesentry.model.CheckResult;

class UptimeStatsTest {

    private static final LocalDateTime DAY = LocalDateTime.of(2026, 3, 1, 0, 0);

    private static CheckResult at(int minute, boolean ok, long ms) {
        return new CheckResult(1, "Web", DAY.plusMinutes(minute).format(UptimeStats.TS), ok, ms, ok ? "HTTP 200" : "HTTP 503");
    }

    @Test
    void anOutageRunsFromTheFirstFailedCheckToTheNextGoodOne() {
        List<CheckResult> checks = List.of(at(0, true, 100), at(1, false, -1), at(2, false, -1), at(3, true, 300));
        UptimeStats.Figures f = UptimeStats.compute(checks, DAY, DAY.plusDays(1), DAY.plusDays(1));
        assertEquals(50.0, f.availability());
        assertEquals(1, f.outages().size());
        assertEquals(120_000, f.downtimeMs());
        assertEquals(200.0, f.avgMs());
    }

    @Test
    void anOutageThatStartedEarlierIsClippedToThePeriod() {
        List<CheckResult> checks = List.of(at(0, false, -1), at(10, true, 100));
        UptimeStats.Figures f = UptimeStats.compute(checks, DAY.plusMinutes(5), DAY.plusDays(1), DAY.plusDays(1));
        assertEquals(300_000, f.downtimeMs());
    }

    @Test
    void anyFailureKeepsTheFigureBelowOneHundredPercent() {
        assertEquals("100%", UptimeStats.pct(100.0));
        // One failed check out of a month of minute checks.
        assertEquals("99.99%", UptimeStats.pct((43_200 - 1) * 100.0 / 43_200));
        assertEquals("50.00%", UptimeStats.pct(50.0));
        assertEquals("no data", UptimeStats.pct(null));
    }
}
