package com.uptimesentry.monitor;

import com.uptimesentry.model.MonitoredTarget;

/**
 * PingMonitor implements the Monitorable interface for ICMP ping-based monitoring.
 * It checks the availability of a network device (host, router, NAS, etc.) by
 * sending ICMP ping requests.
 */
public class PingMonitor implements Monitorable {
    
    private final MonitoredTarget target;
    private long lastResponseTime;
    private String lastMessage;
    
    /**
     * Constructor for creating a PingMonitor.
     * 
     * @param target the target configuration to monitor
     */
    public PingMonitor(MonitoredTarget target) {
        this.target = target;
        this.lastResponseTime = 0;
    }
    
    /**
     * Checks the availability of a network target by sending ICMP ping requests.
     * Returns true if the host responds within the timeout, false otherwise.
     * 
     * @return true if available, false otherwise
     */
    @Override
    public boolean checkAvailability() {
        String host = target.getHost();
        int timeout = target.getTimeout();

        try {
            long startTime = System.currentTimeMillis();
            boolean reachable = com.uptimesentry.util.NetworkUtil.ping(host, timeout);
            long endTime = System.currentTimeMillis();
            this.lastResponseTime = reachable ? (endTime - startTime) : -1;
            this.lastMessage = reachable ? "Reply in " + (endTime - startTime) + " ms" : "No reply within " + timeout + " s";
            return reachable;
        } catch (Exception e) {
            this.lastResponseTime = -1;
            this.lastMessage = "Ping failed: " + e.getMessage();
            return false;
        }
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
