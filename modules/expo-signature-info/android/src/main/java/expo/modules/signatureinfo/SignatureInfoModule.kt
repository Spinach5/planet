package expo.modules.signatureinfo

import android.content.pm.PackageManager
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.io.ByteArrayInputStream
import java.security.MessageDigest
import java.security.cert.CertificateFactory
import java.security.cert.X509Certificate
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

/**
 * 签名信息原生模块
 *
 * 通过 PackageManager 获取「当前已安装 app」与「指定 APK 文件」的签名证书，
 * 返回与 apksigner `--print-certs` 一致的 SHA-256 指纹（证书 DER 编码的哈希）。
 *
 * 仅用于 Android；iOS 上模块未链接，JS 端会降级为纯 JS 方案。
 */
class SignatureInfoModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("SignatureInfo")

    AsyncFunction("getInstalledAppSignature") {
      val context = appContext.reactContext ?: return@AsyncFunction null
      val pm = context.packageManager
      val packageName = context.packageName
      val info = pm.getPackageInfo(packageName, PackageManager.GET_SIGNATURES)
      val cert = info.signatures.firstOrNull()?.toByteArray() ?: return@AsyncFunction null
      buildSignatureInfo(cert)
    }

    AsyncFunction("getApkSignature") { apkPath: String ->
      val context = appContext.reactContext ?: return@AsyncFunction null
      val pm = context.packageManager
      val info = pm.getPackageArchiveInfo(apkPath, PackageManager.GET_SIGNATURES)
        ?: return@AsyncFunction null
      val cert = info.signatures.firstOrNull()?.toByteArray() ?: return@AsyncFunction null
      buildSignatureInfo(cert)
    }
  }

  private fun buildSignatureInfo(certBytes: ByteArray): Map<String, Any?> {
    val digest = MessageDigest.getInstance("SHA-256").digest(certBytes)
    val fingerprint = digest.joinToString("") { "%02x".format(it) }

    var certificateDN = ""
    var validFrom = ""
    var validTo = ""
    try {
      val cf = CertificateFactory.getInstance("X.509")
      val x509 = cf.generateCertificate(ByteArrayInputStream(certBytes)) as X509Certificate
      certificateDN = x509.subjectX500Principal.name
      validFrom = formatDate(x509.notBefore)
      validTo = formatDate(x509.notAfter)
    } catch (_: Exception) {
      // 解析失败仅保留指纹
    }

    return mapOf(
      "fingerprint" to fingerprint,
      "certificateDN" to certificateDN,
      "validFrom" to validFrom,
      "validTo" to validTo,
    )
  }

  private fun formatDate(date: Date): String =
    SimpleDateFormat("yyyy-MM-dd", Locale.US).format(date)
}
