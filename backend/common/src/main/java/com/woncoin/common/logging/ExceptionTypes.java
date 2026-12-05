package com.woncoin.common.logging;

import com.woncoin.common.exception.BusinessException;
import java.util.ArrayList;
import java.util.List;
import java.util.StringJoiner;

// 외부 SDK·드라이버 예외의 메시지에는 요청 원문·헤더·SQL 값이 섞일 수 있어 로그에는 원인 사슬의 타입과 위치만 남긴다.
public final class ExceptionTypes {

  private static final int MAX_DEPTH = 5;
  private static final int FRAMES_PER_CAUSE = 5;
  private static final int MAX_LINES = 30;

  private ExceptionTypes() {}

  public static String chain(Throwable error) {
    StringJoiner names = new StringJoiner(" <- ");
    Throwable current = error;
    for (int depth = 0; current != null && depth < MAX_DEPTH; depth++) {
      names.add(name(current));
      current = current.getCause();
    }
    return names.toString();
  }

  // 예상하지 못한 예외의 원인을 찾을 수 있게 단계마다 위쪽 프레임(클래스.메서드:줄)만 남긴다. 메시지는 넣지 않는다.
  public static String trace(Throwable error) {
    List<String> lines = new ArrayList<>();
    Throwable current = error;
    for (int depth = 0; current != null && depth < MAX_DEPTH; depth++) {
      lines.add((depth == 0 ? "" : "caused by ") + name(current));
      StackTraceElement[] frames = current.getStackTrace();
      for (int i = 0; i < Math.min(FRAMES_PER_CAUSE, frames.length); i++) {
        lines.add("  at " + frame(frames[i]));
      }
      current = current.getCause();
    }
    if (lines.size() > MAX_LINES) {
      lines = new ArrayList<>(lines.subList(0, MAX_LINES));
      lines.add("  ...");
    }
    return String.join("\n", lines);
  }

  private static String frame(StackTraceElement frame) {
    String location = frame.getClassName() + "." + frame.getMethodName();
    return frame.getLineNumber() > 0 ? location + ":" + frame.getLineNumber() : location;
  }

  private static String name(Throwable error) {
    if (error instanceof BusinessException business) {
      return "BusinessException(" + business.getErrorCode().getCode() + ")";
    }
    return error.getClass().getSimpleName();
  }
}
