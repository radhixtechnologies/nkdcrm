import 'dart:io';
import 'package:dio/dio.dart';
import 'package:flutter/material.dart';
import 'package:open_filex/open_filex.dart';
import 'package:path_provider/path_provider.dart';
import '../network/api_client.dart';

class FileDownloader {
  FileDownloader._();

  static Future<void> downloadAndOpen(
    BuildContext context, {
    required String endpoint,
    required String fileName,
  }) async {
    final messenger = ScaffoldMessenger.of(context);
    messenger.showSnackBar(
      SnackBar(
        content: Text('Downloading $fileName...'),
        duration: const Duration(seconds: 2),
      ),
    );

    try {
      final dir = await getTemporaryDirectory();
      final savePath = '${dir.path}${Platform.pathSeparator}$fileName';

      await ApiClient.instance.dio.download(
        endpoint,
        savePath,
        options: Options(responseType: ResponseType.bytes),
      );

      final result = await OpenFilex.open(savePath);
      if (result.type != ResultType.done && context.mounted) {
        messenger.showSnackBar(
          SnackBar(content: Text('Saved to $savePath (${result.message})')),
        );
      }
    } catch (e) {
      if (context.mounted) {
        messenger.showSnackBar(
          SnackBar(
            content: Text('Download failed: ${ApiClient.extractError(e)}'),
            backgroundColor: Colors.red.shade600,
          ),
        );
      }
    }
  }
}
