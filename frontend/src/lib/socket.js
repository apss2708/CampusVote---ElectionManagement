/**
 * Singleton WebSocket Client for CampusVote Real-Time Telemetry.
 *
 * Real-time push is optional: the backend does not expose a WebSocket
 * endpoint in the standard deployment. When VITE_API_WS_URL is not set the
 * client stays inert — `on()` still returns an unsubscribe function so
 * callers work unchanged and simply fall back to HTTP polling.
 */

const configuredUrl = import.meta.env.VITE_API_WS_URL || ''

class SocketClient {
  constructor() {
    this.socket = null;
    this.listeners = new Map();
    this.reconnectAttempts = 0;
    this.maxReconnectAttempts = 5;
    this.reconnectInterval = 3000;
    this.url = configuredUrl;
    this.enabled = Boolean(configuredUrl);
    this.manuallyClosed = false;
  }

  connect() {
    if (!this.enabled) return;

    if (this.socket && (this.socket.readyState === WebSocket.OPEN || this.socket.readyState === WebSocket.CONNECTING)) {
      return;
    }

    try {
      // The server refuses unauthenticated upgrades; browsers cannot set
      // Authorization headers on WebSocket handshakes, so the token travels
      // as a query parameter (HttpOnly cookie sessions will supersede this).
      const token = localStorage.getItem('auth_token');
      const url = token ? `${this.url}${this.url.includes('?') ? '&' : '?'}token=${encodeURIComponent(token)}` : this.url;
      this.socket = new WebSocket(url);

      this.socket.onopen = () => {
        this.reconnectAttempts = 0;
        this.emit('CONNECTION_SUCCESS', { timestamp: new Date().toISOString() });
      };

      this.socket.onmessage = (event) => {
        try {
          const data = JSON.parse(event.data);
          if (data.type) {
            this.emit(data.type, data.payload || data);
          }
        } catch {
          // Ignore malformed frames — telemetry is best-effort.
        }
      };

      this.socket.onclose = () => {
        if (!this.manuallyClosed) this.attemptReconnect();
      };

      // Errors are surfaced through onclose; avoid noisy console output.
      this.socket.onerror = () => {};
    } catch {
      this.attemptReconnect();
    }
  }

  attemptReconnect() {
    if (!this.enabled) return;
    if (this.reconnectAttempts < this.maxReconnectAttempts) {
      this.reconnectAttempts++;
      setTimeout(() => this.connect(), this.reconnectInterval);
    }
  }

  on(event, callback) {
    if (!this.listeners.has(event)) {
      this.listeners.set(event, new Set());
    }
    this.listeners.get(event).add(callback);

    // Return unsubscribe function
    return () => this.off(event, callback);
  }

  off(event, callback) {
    if (this.listeners.has(event)) {
      this.listeners.get(event).delete(callback);
    }
  }

  emit(event, data) {
    if (this.listeners.has(event)) {
      this.listeners.get(event).forEach(callback => callback(data));
    }
  }

  disconnect() {
    this.manuallyClosed = true;
    if (this.socket) {
      this.socket.close();
      this.socket = null;
    }
  }
}

const socket = new SocketClient();
export default socket;
