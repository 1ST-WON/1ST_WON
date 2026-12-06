package com.woncoin.issuer.global.client;

import com.sun.net.httpserver.HttpExchange;
import com.sun.net.httpserver.HttpServer;
import java.io.IOException;
import java.io.OutputStream;
import java.net.InetAddress;
import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.List;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.CopyOnWriteArrayList;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;

// 실제 HTTP로 응답해야 연결·시간 초과·리다이렉트·본문 파싱까지 클라이언트 그대로 검증할 수 있다.
public final class FakeBroker implements AutoCloseable {

  private final HttpServer server;
  private final ExecutorService executor =
      Executors.newCachedThreadPool(Thread.ofPlatform().daemon().factory());
  private final Map<String, Reply> replies = new ConcurrentHashMap<>();
  private final List<Recorded> requests = new CopyOnWriteArrayList<>();

  private FakeBroker(HttpServer server) {
    this.server = server;
  }

  public static FakeBroker start() {
    try {
      HttpServer server =
          HttpServer.create(new InetSocketAddress(InetAddress.getLoopbackAddress(), 0), 0);
      FakeBroker broker = new FakeBroker(server);
      server.createContext("/", broker::handle);
      server.setExecutor(broker.executor);
      server.start();
      return broker;
    } catch (IOException e) {
      throw new IllegalStateException(e);
    }
  }

  public String url() {
    return "http://127.0.0.1:" + server.getAddress().getPort();
  }

  public void reply(String path, int status, String contentType, String body) {
    replies.put(path, new Reply(status, contentType, body, Duration.ZERO, null, Duration.ZERO));
  }

  public void json(String path, String body) {
    reply(path, 200, "application/json", body);
  }

  public void delayed(String path, Duration delay, String body) {
    replies.put(path, new Reply(200, "application/json", body, delay, null, Duration.ZERO));
  }

  // 상태 줄과 헤더는 바로 보내고 본문만 늦게 보낸다.
  public void stalledBody(String path, Duration stall, String body) {
    replies.put(path, new Reply(200, "application/json", body, Duration.ZERO, null, stall));
  }

  public void redirect(String path, String location) {
    replies.put(path, new Reply(302, null, "", Duration.ZERO, location, Duration.ZERO));
  }

  public List<Recorded> requests() {
    return List.copyOf(requests);
  }

  public void reset() {
    replies.clear();
    requests.clear();
  }

  // 멈춰 있는 응답 스레드까지 끝내야 다음 테스트로 스레드가 새지 않는다.
  @Override
  public void close() {
    server.stop(0);
    executor.shutdownNow();
    try {
      if (!executor.awaitTermination(5, TimeUnit.SECONDS)) {
        throw new IllegalStateException("가짜 Broker 스레드가 끝나지 않았다.");
      }
    } catch (InterruptedException e) {
      Thread.currentThread().interrupt();
    }
  }

  private void handle(HttpExchange exchange) throws IOException {
    String path = exchange.getRequestURI().getPath();
    requests.add(
        new Recorded(
            exchange.getRequestMethod(),
            path,
            exchange.getRequestURI().getRawQuery(),
            exchange.getRequestHeaders().getFirst("Authorization"),
            exchange.getRequestHeaders().getFirst("X-Issuer-Project-Id"),
            exchange.getRequestHeaders().getFirst("Content-Type"),
            new String(exchange.getRequestBody().readAllBytes(), StandardCharsets.UTF_8),
            exchange.getRequestHeaders().getFirst("X-Request-Id")));
    Reply reply =
        replies.getOrDefault(path, new Reply(404, null, "", Duration.ZERO, null, Duration.ZERO));
    try {
      Thread.sleep(reply.delay());
    } catch (InterruptedException e) {
      Thread.currentThread().interrupt();
      return;
    }
    if (reply.contentType() != null) {
      exchange.getResponseHeaders().set("Content-Type", reply.contentType());
    }
    if (reply.location() != null) {
      exchange.getResponseHeaders().set("Location", reply.location());
    }
    byte[] body = reply.body().getBytes(StandardCharsets.UTF_8);
    exchange.sendResponseHeaders(reply.status(), body.length == 0 ? -1 : body.length);
    try (OutputStream out = exchange.getResponseBody()) {
      if (!reply.bodyStall().isZero()) {
        out.flush();
        try {
          Thread.sleep(reply.bodyStall());
        } catch (InterruptedException e) {
          Thread.currentThread().interrupt();
          return;
        }
      }
      out.write(body);
    }
  }

  private record Reply(
      int status,
      String contentType,
      String body,
      Duration delay,
      String location,
      Duration bodyStall) {}

  public record Recorded(
      String method,
      String path,
      String query,
      String authorization,
      String projectHeader,
      String contentType,
      String body,
      String requestId) {}
}
