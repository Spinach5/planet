export interface SignatureInfo {
  /** SHA-256 指纹，十六进制字符串（与 apksigner 输出的 SHA-256 digest 一致） */
  fingerprint: string;
  /** 证书 DN（Distinguished Name），如 "CN=Android Debug, OU=Android, C=US" */
  certificateDN: string;
  /** 证书有效期起始 YYYY-MM-DD */
  validFrom: string;
  /** 证书有效期截止 YYYY-MM-DD */
  validTo: string;
}
