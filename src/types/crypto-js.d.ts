declare module "crypto-js" {
  interface Hasher {
    toString: (encoder?: { toString: (wordArray: unknown) => string }) => string;
  }
  interface Encoder {
    toString: (wordArray: unknown) => string;
  }
  const CryptoJS: {
    MD5: (s: string) => Hasher;
    SHA256: (s: string) => Hasher;
    enc: {
      Hex: Encoder;
      Utf8: Encoder;
    };
  };
  export default CryptoJS;
}
