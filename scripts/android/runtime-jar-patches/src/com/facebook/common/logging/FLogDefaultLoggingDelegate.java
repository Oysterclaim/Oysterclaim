package com.facebook.common.logging;

public class FLogDefaultLoggingDelegate implements LoggingDelegate {
  public static final FLogDefaultLoggingDelegate sInstance = new FLogDefaultLoggingDelegate();

  private int minimumLoggingLevel = Integer.MAX_VALUE;
  private String applicationTag = "";

  public static FLogDefaultLoggingDelegate getInstance() {
    return sInstance;
  }

  public void setApplicationTag(String applicationTag) {
    this.applicationTag = applicationTag == null ? "" : applicationTag;
  }

  public void setMinimumLoggingLevel(int level) {
    this.minimumLoggingLevel = level;
  }

  public int getMinimumLoggingLevel() {
    return minimumLoggingLevel;
  }

  public boolean isLoggable(int level) {
    return false;
  }

  public void v(String tag, String msg) {}

  public void v(String tag, String msg, Throwable tr) {}

  public void d(String tag, String msg) {}

  public void d(String tag, String msg, Throwable tr) {}

  public void i(String tag, String msg) {}

  public void i(String tag, String msg, Throwable tr) {}

  public void w(String tag, String msg) {}

  public void w(String tag, String msg, Throwable tr) {}

  public void e(String tag, String msg) {}

  public void e(String tag, String msg, Throwable tr) {}

  public void wtf(String tag, String msg) {}

  public void wtf(String tag, String msg, Throwable tr) {}

  public void log(int priority, String tag, String msg) {}
}
