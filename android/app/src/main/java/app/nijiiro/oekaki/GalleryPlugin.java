package app.nijiiro.oekaki;

import android.content.ContentResolver;
import android.content.ContentValues;
import android.net.Uri;
import android.os.Build;
import android.os.Environment;
import android.provider.MediaStore;
import android.util.Base64;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.OutputStream;

/**
 * Saves pictures and videos into the device's shared folders, where the photos app shows them.
 * Uses MediaStore, which needs no permission from Android 10 on. Older versions are not served.
 */
@CapacitorPlugin(name = "Gallery")
public class GalleryPlugin extends Plugin {

    private static final String ALBUM = "NijiiroOekaki";

    /** Expects `base64` (PNG bytes) and `name` (file name without extension). */
    @PluginMethod
    public void saveImage(PluginCall call) {
        String name = call.getString("name");
        if (name == null) {
            call.reject("name is required");
            return;
        }
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.Q) {
            call.unavailable("Saving needs Android 10 or newer");
            return;
        }
        save(
            call,
            MediaStore.Images.Media.getContentUri(MediaStore.VOLUME_EXTERNAL_PRIMARY),
            name + ".png",
            "image/png",
            Environment.DIRECTORY_PICTURES
        );
    }

    /** Expects `base64` (video bytes), `name` (file name with extension) and `mimeType`. */
    @PluginMethod
    public void saveVideo(PluginCall call) {
        String name = call.getString("name");
        String mimeType = call.getString("mimeType");
        if (name == null || !("video/mp4".equals(mimeType) || "video/webm".equals(mimeType))) {
            call.reject("name and a video mimeType are required");
            return;
        }
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.Q) {
            call.unavailable("Saving needs Android 10 or newer");
            return;
        }
        save(
            call,
            MediaStore.Video.Media.getContentUri(MediaStore.VOLUME_EXTERNAL_PRIMARY),
            name,
            mimeType,
            Environment.DIRECTORY_MOVIES
        );
    }

    private void save(PluginCall call, Uri collection, String fileName, String mimeType, String folder) {
        String base64 = call.getString("base64");
        if (base64 == null) {
            call.reject("base64 is required");
            return;
        }
        ContentResolver resolver = getContext().getContentResolver();
        ContentValues values = new ContentValues();
        values.put(MediaStore.MediaColumns.DISPLAY_NAME, fileName);
        values.put(MediaStore.MediaColumns.MIME_TYPE, mimeType);
        values.put(MediaStore.MediaColumns.RELATIVE_PATH, folder + "/" + ALBUM);
        // Hidden from other apps until the bytes are all written.
        values.put(MediaStore.MediaColumns.IS_PENDING, 1);

        Uri uri = resolver.insert(collection, values);
        if (uri == null) {
            call.reject("The file could not be created");
            return;
        }
        try (OutputStream out = resolver.openOutputStream(uri)) {
            if (out == null) {
                throw new java.io.IOException("No output stream");
            }
            out.write(Base64.decode(base64, Base64.DEFAULT));
            values.clear();
            values.put(MediaStore.MediaColumns.IS_PENDING, 0);
            resolver.update(uri, values, null, null);
            call.resolve();
        } catch (Exception error) {
            // Do not leave a half-written file behind.
            resolver.delete(uri, null, null);
            call.reject("The file could not be written", error);
        }
    }
}
