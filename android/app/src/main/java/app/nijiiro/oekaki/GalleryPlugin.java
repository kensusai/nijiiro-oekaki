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
 * Saves a picture into the device's shared Pictures folder, where the photos app shows it.
 * Uses MediaStore, which needs no permission from Android 10 on. Older versions are not served.
 */
@CapacitorPlugin(name = "Gallery")
public class GalleryPlugin extends Plugin {

    private static final String ALBUM = "NijiiroOekaki";

    @PluginMethod
    public void saveImage(PluginCall call) {
        String base64 = call.getString("base64");
        String name = call.getString("name");
        if (base64 == null || name == null) {
            call.reject("base64 and name are required");
            return;
        }
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.Q) {
            call.unavailable("Saving pictures needs Android 10 or newer");
            return;
        }

        ContentResolver resolver = getContext().getContentResolver();
        ContentValues values = new ContentValues();
        values.put(MediaStore.Images.Media.DISPLAY_NAME, name + ".png");
        values.put(MediaStore.Images.Media.MIME_TYPE, "image/png");
        values.put(MediaStore.Images.Media.RELATIVE_PATH, Environment.DIRECTORY_PICTURES + "/" + ALBUM);
        // Hidden from other apps until the bytes are all written.
        values.put(MediaStore.Images.Media.IS_PENDING, 1);

        Uri uri = resolver.insert(MediaStore.Images.Media.getContentUri(MediaStore.VOLUME_EXTERNAL_PRIMARY), values);
        if (uri == null) {
            call.reject("The picture could not be created");
            return;
        }
        try (OutputStream out = resolver.openOutputStream(uri)) {
            if (out == null) {
                throw new java.io.IOException("No output stream");
            }
            out.write(Base64.decode(base64, Base64.DEFAULT));
            values.clear();
            values.put(MediaStore.Images.Media.IS_PENDING, 0);
            resolver.update(uri, values, null, null);
            call.resolve();
        } catch (Exception error) {
            // Do not leave a half-written picture behind.
            resolver.delete(uri, null, null);
            call.reject("The picture could not be written", error);
        }
    }
}
