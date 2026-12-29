package com.uptimesentry.service;

import static org.junit.jupiter.api.Assertions.assertEquals;

import java.util.List;
import java.util.Map;

import org.junit.jupiter.api.Test;

import com.uptimesentry.model.MonitoredTarget;

class EmailTemplateTest {

    private static Map<String, String> vars(String type) {
        MonitoredTarget t = new MonitoredTarget(1, "Box", type, "box.local", 5, "", List.of());
        return EmailService.variables(t, new EmailService.Outage("then", "now", 90_000, 2, "", -1), false);
    }

    @Test
    void theTypePlaceholderNamesTheCheckThatRan() {
        assertEquals("HTTP", vars("HTTP").get("type"));
        assertEquals("Ping", vars("PING").get("type"));
        assertEquals("TCP", vars("TCP").get("type"));
        assertEquals("DNS", vars("DNS").get("type"));
        assertEquals("SSL", vars("ssl").get("type"));
    }

    @Test
    void unknownPlaceholdersStayAsWritten() {
        assertEquals("Box is DOWN after 1 min {nope} $1", EmailService.render("{target} is {status} after {duration} {nope} $1", vars("HTTP")));
    }
}
