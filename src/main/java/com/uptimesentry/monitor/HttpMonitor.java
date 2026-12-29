package com.uptimesentry.monitor;

import java.net.HttpURLConnection;
import java.net.URL;

import com.uptimesentry.model.MonitoredTarget;

/**
 * HttpMonitor implements the Monitorable interface for HTTP-based monitoring.
 * It checks the availability of a web service by sending an HTTP request and
 * evaluating the response code.
 */
public class HttpMonitor implements Monitorable {
    
    private final MonitoredTarget target;
    private long lastResponseTime;
    private String lastMessage;
    
    /**
     * Constructor for creating an HttpMonitor.
     * * @param target the target configuration to monitor
     */
    public HttpMonitor(MonitoredTarget target) {
        this.target = target;
        this.lastResponseTime = 0;
    }
    
    /**
     * Checks the availability of an HTTP target by sending a request and checking
     * the response code. Returns true for success codes (e.g., 200), false for errors.
     * * @return true if available, false otherwise
     */
    @Override
    public boolean checkAvailability() {
        String host = com.uptimesentry.util.NetworkUtil.normalizeHttpUrl(target.getHost());
        int timeout = target.getTimeout() > 0 ? target.getTimeout() : 5; // 0 would mean "wait forever" below.
        
        try {
            HttpURLConnection connection = (HttpURLConnection) new URL(host).openConnection();
            connection.setConnectTimeout(timeout * 1000); // converting to ms
            connection.setReadTimeout(timeout * 1000);
            
            long startTime = System.currentTimeMillis();
            
            // This line opens the connection and gets the status code simultaneously
            int responseCode = connection.getResponseCode();
            
            long endTime = System.currentTimeMillis();
            this.lastResponseTime = endTime - startTime;

            boolean codeAcceptable;
            if (target.getAcceptableStatusCodes() == null || target.getAcceptableStatusCodes().isEmpty()) {
                codeAcceptable = (responseCode >= 200 && responseCode < 300);
            } else {
                codeAcceptable = target.getAcceptableStatusCodes().contains(responseCode);
            }

            if (!codeAcceptable) {
                lastMessage = "HTTP " + responseCode + " (not an accepted status)";
                return false;
            }
            lastMessage = "HTTP " + responseCode;

            // Keyword content matching check
            String rule = target.getKeywordRule();
            String kw = target.getKeyword();

            if (kw != null && !kw.trim().isEmpty() && !"DISABLED".equalsIgnoreCase(rule)) {
                try {
                    java.io.InputStream is = (responseCode >= 400) ? connection.getErrorStream() : connection.getInputStream();
                    if (is != null) {
                        String body = new String(is.readAllBytes(), java.nio.charset.StandardCharsets.UTF_8);
                        if ("MUST_CONTAIN".equalsIgnoreCase(rule)) {
                            if (!body.contains(kw)) {
                                lastMessage = "HTTP " + responseCode + ", but the page doesn't contain \"" + kw + "\"";
                                return false;
                            }
                        } else if ("MUST_NOT_CONTAIN".equalsIgnoreCase(rule)) {
                            if (body.contains(kw)) {
                                lastMessage = "HTTP " + responseCode + ", but the page contains \"" + kw + "\"";
                                return false;
                            }
                        }
                    }
                } catch (Exception kwEx) {
                    lastMessage = "Couldn't read the page: " + describe(kwEx, timeout);
                    return false;
                }
            }

            return true;
            
        } catch (Exception e) {
            // Error connecting, timeout, bad URL format, etc.
            this.lastResponseTime = -1; // Indicate failure
            this.lastMessage = describe(e, timeout);
            return false;
        }
    }

    /** Turns a connection exception into a short reason a person can act on. */
    static String describe(Exception e, int timeoutSeconds) {
        if (e instanceof java.net.SocketTimeoutException) return "No response within " + timeoutSeconds + " s";
        if (e instanceof java.net.UnknownHostException) return "Host not found (DNS): " + e.getMessage();
        if (e instanceof java.net.ConnectException) return "Connection refused";
        if (e instanceof javax.net.ssl.SSLException) return "TLS/certificate error: " + e.getMessage();
        if (e instanceof java.net.MalformedURLException) return "Invalid URL";
        String msg = e.getMessage();
        return msg == null || msg.isBlank() ? e.getClass().getSimpleName() : msg;
    }

    @Override
    public String getLastMessage() {
        return lastMessage;
    }
    

    @Override
    public long getResponseTime() {
        return lastResponseTime;
    }
    

    @Override
    public int getTimeout() {
        return target.getTimeout();
    }

    @Override
    public void executeRecovery() {
        Monitors.runRecovery(target);
    }
}
