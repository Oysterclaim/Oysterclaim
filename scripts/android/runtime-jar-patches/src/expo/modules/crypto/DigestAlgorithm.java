package expo.modules.crypto;

import expo.modules.kotlin.types.Enumerable;

public enum DigestAlgorithm implements Enumerable {
  SHA256("SHA-256"),
  SHA384("SHA-384"),
  SHA512("SHA-512");

  private final String value;

  DigestAlgorithm(String value) {
    this.value = value;
  }

  public String getValue() {
    return value;
  }
}
