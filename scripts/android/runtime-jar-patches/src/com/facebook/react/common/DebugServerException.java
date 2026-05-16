package com.facebook.react.common;

import java.util.regex.Matcher;
import java.util.regex.Pattern;

public final class DebugServerException extends RuntimeException {
  public static final Companion Companion = new Companion();

  private static final String GENERIC_ERROR_MESSAGE =
      "\n\nTry the following to fix the issue:\n"
          + "\\u2022 Ensure that Metro is running\n"
          + "\\u2022 Ensure that your device/emulator is connected to the development machine and has USB debugging enabled\n"
          + "\\u2022 Ensure Airplane Mode is disabled\n"
          + "\\u2022 If you're on a physical device connected to the same machine, run 'adb reverse tcp:<PORT> tcp:<PORT>' to forward requests from your device\n"
          + "\\u2022 If your device is on the same Wi-Fi network, set 'Debug server host & port for device' in 'Dev settings' using your development server endpoint and port\n\n";

  private final String originalMessage;

  public DebugServerException(String description) {
    super(description);
    this.originalMessage = description;
  }

  public DebugServerException(String detailMessage, Throwable throwable) {
    super(detailMessage, throwable);
    this.originalMessage = detailMessage;
  }

  private DebugServerException(String description, String filename, int line, int column) {
    super(description + "\n\nEndpoint: " + filename + ":" + line + ":" + column);
    this.originalMessage = description;
  }

  public String getOriginalMessage() {
    return originalMessage;
  }

  public static DebugServerException makeGeneric(
      String reason,
      String extraData,
      Throwable throwable
  ) {
    return Companion.makeGeneric(reason, extraData, throwable);
  }

  public static DebugServerException makeGeneric(
      String reason,
      String extraData,
      String genericErrorMessage,
      Throwable throwable
  ) {
    return Companion.makeGeneric(reason, extraData, genericErrorMessage, throwable);
  }

  public static DebugServerException parse(String str, String sourceUrl) {
    return Companion.parse(str, sourceUrl);
  }

  public static String access$getGENERIC_ERROR_MESSAGE$cp() {
    return GENERIC_ERROR_MESSAGE;
  }

  public static final class Companion {
    private static final Pattern STACK_FRAME =
        Pattern.compile("\\(([^:]+):(\\d+):(\\d+)\\)");

    private static boolean hasText(String value) {
      return value != null && !value.trim().isEmpty();
    }

    public DebugServerException makeGeneric(
        String reason,
        String extraData,
        Throwable throwable
    ) {
      return makeGeneric(reason, extraData, GENERIC_ERROR_MESSAGE, throwable);
    }

    public DebugServerException makeGeneric(
        String reason,
        String extraData,
        String genericErrorMessage,
        Throwable throwable
    ) {
      StringBuilder message = new StringBuilder();

      if (hasText(reason)) {
        message.append(reason.trim());
      }

      if (hasText(extraData)) {
        if (message.length() > 0) {
          message.append("\n\n");
        }
        message.append(extraData.trim());
      }

      if (hasText(genericErrorMessage)) {
        message.append(genericErrorMessage);
      }

      return new DebugServerException(message.toString(), throwable);
    }

    public DebugServerException parse(String str, String sourceUrl) {
      if (!hasText(str)) {
        return null;
      }

      String[] lines = str.split("\\r?\\n");
      String description = lines.length > 0 ? lines[0] : str;
      Matcher matcher = STACK_FRAME.matcher(str);

      if (matcher.find()) {
        String file = matcher.group(1);
        int line = parseInt(matcher.group(2), -1);
        int column = parseInt(matcher.group(3), -1);
        if (line >= 0 && column >= 0) {
          return new DebugServerException(description, file, line, column);
        }
      }

      return new DebugServerException(description + GENERIC_ERROR_MESSAGE);
    }

    private static int parseInt(String value, int fallback) {
      try {
        return Integer.parseInt(value);
      } catch (NumberFormatException ignored) {
        return fallback;
      }
    }
  }
}
