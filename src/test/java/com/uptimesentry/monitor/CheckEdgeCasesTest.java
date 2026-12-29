package com.uptimesentry.monitor;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTimeoutPreemptively;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.io.IOException;
import java.net.InetAddress;
import java.net.ServerSocket;
import java.time.Duration;
import java.util.List;

import org.junit.jupiter.api.Test;

import com.sun.net.httpserver.HttpServer;
import com.uptimesentry.model.MonitoredTarget;
import com.uptimesentry.util.NetworkUtil;

class CheckEdgeCasesTest {

    private static MonitoredTarget http(String url, int timeout) {
        return new MonitoredTarget(1, "Web", "HTTP", url, timeout, "", List.of());
    }

    @Test
    void aTimeoutOfZeroDoesNotWaitForever() throws IOException {
        // Accepts the connection and never answers.
        try (ServerSocket silent = new ServerSocket(0, 5, InetAddress.getLoopbackAddress())) {
            HttpMonitor monitor = new HttpMonitor(http("http://127.0.0.1:" + silent.getLocalPort() + "/", 0));
            assertTimeoutPreemptively(Duration.ofSeconds(15), () -> assertFalse(monitor.checkAvailability()));
        }
    }

    @Test
    void httpStatusAndKeywordDecideWhetherAPageIsUp() throws IOException {
        HttpServer server = HttpServer.create(new java.net.InetSocketAddress(InetAddress.getLoopbackAddress(), 0), 0);
        server.createContext("/", exchange -> {
            byte[] body = "all systems go".getBytes();
            int code = exchange.getRequestURI().getPath().equals("/missing") ? 404 : 200;
            exchange.sendResponseHeaders(code, body.length);
            exchange.getResponseBody().write(body);
            exchange.close();
        });
        server.start();
        String base = "http://127.0.0.1:" + server.getAddress().getPort();
        try {
            assertTrue(new HttpMonitor(http(base + "/", 5)).checkAvailability());
            assertFalse(new HttpMonitor(http(base + "/missing", 5)).checkAvailability());

            MonitoredTarget accepts404 = http(base + "/missing", 5);
            accepts404.setAcceptableStatusCodes(List.of(404));
            assertTrue(new HttpMonitor(accepts404).checkAvailability());

            MonitoredTarget keyword = http(base + "/", 5);
            keyword.setKeyword("systems");
            keyword.setKeywordRule("MUST_CONTAIN");
            assertTrue(new HttpMonitor(keyword).checkAvailability());
            keyword.setKeywordRule("MUST_NOT_CONTAIN");
            assertFalse(new HttpMonitor(keyword).checkAvailability());
        } finally {
            server.stop(0);
        }
    }

    @Test
    void pingHostKeepsIpv6AddressesWhole() {
        assertEquals("::1", NetworkUtil.cleanPingHost("::1"));
        assertEquals("fe80::1", NetworkUtil.cleanPingHost(" fe80::1 "));
        assertEquals("::1", NetworkUtil.cleanPingHost("http://[::1]:8080/path"));
        assertEquals("nas.local", NetworkUtil.cleanPingHost("https://nas.local:5001/x"));
        assertEquals("192.168.1.10", NetworkUtil.cleanPingHost("192.168.1.10:80"));
    }
}
