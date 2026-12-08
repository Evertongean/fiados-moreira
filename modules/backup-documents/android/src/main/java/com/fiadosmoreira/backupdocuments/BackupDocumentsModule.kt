package com.fiadosmoreira.backupdocuments

import android.app.Activity
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.provider.DocumentsContract
import android.util.Base64
import expo.modules.kotlin.activityresult.AppContextActivityResultContract
import expo.modules.kotlin.activityresult.AppContextActivityResultLauncher
import expo.modules.kotlin.exception.CodedException
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.functions.Coroutine
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.io.InputStream
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext

class BackupDocumentsModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("BackupDocuments")

    lateinit var createDocument: AppContextActivityResultLauncher<String, Uri?>
    RegisterActivityContracts {
      createDocument = registerForActivityResult(CreateBackupDocument())
    }

    AsyncFunction("saveBackup") Coroutine { name: String, encoded: String ->
      require(encoded.length <= MAX_BASE64_LENGTH)
      val uri = createDocument.launch(name)
      if (uri == null) {
        false
      } else {
        if (uri.scheme != "content") throw CodedException("The file picker did not return a document.")
        val context = appContext.reactContext ?: throw Exceptions.ReactContextLost()
        val resolver = context.contentResolver
        withContext(Dispatchers.IO) {
          try {
            val bytes = Base64.decode(encoded, Base64.NO_WRAP)
            require(bytes.size in 1 until MAX_READ_BYTES)
            val output = resolver.openOutputStream(uri, "w")
              ?: throw CodedException("Could not write the backup document.")
            output.use { it.write(bytes) }

            val stream = resolver.openInputStream(uri)
              ?: throw CodedException("Could not reopen the saved backup document.")
            val matches = stream.use {
              val readBack = ByteArray(bytes.size + 1)
              val size = it.readInto(readBack)
              size == bytes.size && bytes.indices.all { index -> bytes[index] == readBack[index] }
            }
            if (!matches) throw CodedException("The saved backup document did not match.")
            true
          } catch (error: Exception) {
            runCatching { DocumentsContract.deleteDocument(resolver, uri) }
            throw error
          }
        }
      }
    }

    AsyncFunction("readBase64") Coroutine { uriString: String, limit: Int ->
      val uri = Uri.parse(uriString)
      require(uri.scheme == "content")
      require(limit in 1..MAX_READ_BYTES)
      val context = appContext.reactContext ?: throw Exceptions.ReactContextLost()

      withContext(Dispatchers.IO) {
        val stream = context.contentResolver.openInputStream(uri)
          ?: throw CodedException("Could not open the selected document.")
        stream.use {
          val bytes = ByteArray(limit)
          val size = it.readInto(bytes)
          Base64.encodeToString(bytes, 0, size, Base64.NO_WRAP)
        }
      }
    }
  }

  private companion object {
    // 32 MiB plus one byte to distinguish a file at the limit from an oversized file.
    const val MAX_READ_BYTES = 32 * 1024 * 1024 + 1
    const val MAX_BASE64_LENGTH = 4 * ((MAX_READ_BYTES + 1) / 3)
  }
}

private fun InputStream.readInto(bytes: ByteArray): Int {
  var size = 0
  while (size < bytes.size) {
    val count = read(bytes, size, bytes.size - size)
    if (count <= 0) break
    size += count
  }
  return size
}

private class CreateBackupDocument : AppContextActivityResultContract<String, Uri?> {
  override fun createIntent(context: Context, input: String) = Intent(Intent.ACTION_CREATE_DOCUMENT).apply {
    addCategory(Intent.CATEGORY_OPENABLE)
    type = "application/octet-stream"
    putExtra(Intent.EXTRA_TITLE, input)
  }

  override fun parseResult(input: String, resultCode: Int, intent: Intent?): Uri? {
    if (resultCode == Activity.RESULT_CANCELED) return null
    return if (resultCode == Activity.RESULT_OK) intent?.data ?: Uri.EMPTY else Uri.EMPTY
  }
}
