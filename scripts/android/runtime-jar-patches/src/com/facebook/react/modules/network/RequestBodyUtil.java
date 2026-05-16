package com.facebook.react.modules.network;

import android.content.Context;
import android.net.Uri;
import android.util.Base64;
import com.facebook.react.common.ReactConstants;
import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.URL;
import java.util.List;
import java.util.zip.GZIPOutputStream;
import android.util.Log;
import okhttp3.MediaType;
import okhttp3.RequestBody;
import okio.BufferedSink;
import okio.ByteString;
import okio.Okio;
import okio.Source;

public final class RequestBodyUtil {
  public static final RequestBodyUtil INSTANCE = new RequestBodyUtil();

  private static final String CONTENT_ENCODING_GZIP = "gzip";

  private RequestBodyUtil() {}

  public static boolean isGzipEncoding(String encodingType) {
    return encodingType != null && CONTENT_ENCODING_GZIP.equalsIgnoreCase(encodingType);
  }

  public static InputStream getFileInputStream(Context context, String fileContentUriStr) {
    if (context == null) {
      throw new NullPointerException("context");
    }
    if (fileContentUriStr == null) {
      throw new NullPointerException("fileContentUriStr");
    }

    try {
      Uri fileContentUri = Uri.parse(fileContentUriStr);
      String scheme = fileContentUri.getScheme();

      if (scheme != null && scheme.startsWith("http")) {
        return INSTANCE.getDownloadFileInputStream(context, fileContentUri);
      }

      if (fileContentUriStr.startsWith("data:")) {
        String[] parts = fileContentUriStr.split(",", -1);
        int index = parts.length - 1;
        while (index >= 0 && parts[index].isEmpty()) {
          index--;
        }

        String encoded = index >= 1 ? parts[1] : "";
        byte[] decoded = Base64.decode(encoded, Base64.DEFAULT);
        return new ByteArrayInputStream(decoded);
      }

      return context.getContentResolver().openInputStream(fileContentUri);
    } catch (Exception e) {
      Log.e(ReactConstants.TAG, "Could not retrieve file for contentUri " + fileContentUriStr, e);
      return null;
    }
  }

  private InputStream getDownloadFileInputStream(Context context, Uri uri) throws IOException {
    URL url = new URL(uri.toString());
    return url.openStream();
  }

  public static RequestBody createGzip(MediaType mediaType, String body) {
    if (body == null) {
      throw new NullPointerException("body");
    }

    ByteArrayOutputStream out = new ByteArrayOutputStream();
    try {
      OutputStream gzip = new GZIPOutputStream(out);
      gzip.write(body.getBytes(java.nio.charset.StandardCharsets.UTF_8));
      gzip.close();
    } catch (IOException e) {
      return null;
    }

    return RequestBody.create(mediaType, out.toByteArray());
  }

  private void closeQuietly(Source source) {
    try {
      source.close();
    } catch (RuntimeException e) {
      throw e;
    } catch (Exception ignored) {
    }
  }

  public static RequestBody create(final MediaType mediaType, final InputStream inputStream) {
    if (inputStream == null) {
      throw new NullPointerException("inputStream");
    }

    return new RequestBody() {
      @Override
      public MediaType contentType() {
        return mediaType;
      }

      @Override
      public long contentLength() {
        try {
          return inputStream.available();
        } catch (IOException e) {
          return 0L;
        }
      }

      @Override
      public void writeTo(BufferedSink sink) throws IOException {
        Source source = null;
        try {
          source = Okio.source(inputStream);
          sink.writeAll(source);
        } finally {
          if (source != null) {
            INSTANCE.closeQuietly(source);
          }
        }
      }
    };
  }

  public static ProgressRequestBody createProgressRequest(
      RequestBody requestBody,
      ProgressListener listener
  ) {
    if (requestBody == null) {
      throw new NullPointerException("requestBody");
    }
    if (listener == null) {
      throw new NullPointerException("listener");
    }

    return new ProgressRequestBody(requestBody, listener);
  }

  public static RequestBody getEmptyBody(String method) {
    if (method == null) {
      throw new NullPointerException("method");
    }

    if ("POST".equals(method) || "PUT".equals(method) || "PATCH".equals(method)) {
      return RequestBody.Companion.create((MediaType) null, ByteString.EMPTY);
    }

    return null;
  }

  public static void access$closeQuietly(RequestBodyUtil self, Source source) {
    self.closeQuietly(source);
  }
}
