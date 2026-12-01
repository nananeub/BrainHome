package de.brainhome.personal;
import android.app.Activity;
import android.content.Intent;
import androidx.activity.result.ActivityResult;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.JSObject;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.ActivityCallback;
@CapacitorPlugin(name="CalendarAuth")
public class CalendarAuthPlugin extends Plugin {
 @PluginMethod public void authorize(PluginCall call){startActivityForResult(call,new Intent(getActivity(),CalendarAuthActivity.class),"authorized");}
 @ActivityCallback private void authorized(PluginCall call,ActivityResult result){if(call==null)return;Intent data=result.getData();if(result.getResultCode()!=Activity.RESULT_OK||data==null){call.reject(data==null?"Google-Anmeldung abgebrochen":data.getStringExtra("error"));return;}JSObject response=new JSObject();response.put("access_token",data.getStringExtra("token"));call.resolve(response);}
}
