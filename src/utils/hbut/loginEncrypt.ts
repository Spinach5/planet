import { JSEncrypt } from 'jsencrypt';

/** 默认 RSA 公钥（湖北工业大学教务系统），单参调用（如 settings.tsx 拓展注册）兼容 */
const DEFAULT_PUBLIC_KEY =
  'MIGfMA0GCSqGSIb3DQEBAQUAA4GNADCBiQKBgQDcwU0RBrR31L3eHKVGogsJKdr36D3rrjUNaZ77yxxO9HSIojA4jyJylCVALkcu4cK+bbGLpedilJSlcyohso+IBI+A/eAfjS/GhIT/OWEsg8/+YLt+asM8+pdISE/T14tTqg/WDe8nqX48dazB0Izu1ytaPPFRWuYqtUTRpZ7IsQIDAQAB';

export default function encryptPassword(
  password: string,
  publicKey: string = DEFAULT_PUBLIC_KEY,
): string {
  const encrypt = new JSEncrypt();
  encrypt.setPublicKey(publicKey);
  const result = encrypt.encrypt(password);

  if (result === false) {
    throw new Error('加密失败，请检查公钥或输入内容');
  }
  return result;
}
