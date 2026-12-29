package app.nijiiro.oekaki;

import android.content.Context;
import android.media.AudioManager;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/**
 * Tells the web side whether the device is in silent or vibrate mode. Web audio plays on the
 * media stream, which ignores that mode, so the app has to hold its sound effects back itself.
 */
@CapacitorPlugin(name = "Ringer")
public class RingerPlugin extends Plugin {

    @PluginMethod
    public void isSilent(PluginCall call) {
        AudioManager audio = (AudioManager) getContext().getSystemService(Context.AUDIO_SERVICE);
        boolean silent = audio != null && audio.getRingerMode() != AudioManager.RINGER_MODE_NORMAL;
        JSObject result = new JSObject();
        result.put("silent", silent);
        call.resolve(result);
    }
}
