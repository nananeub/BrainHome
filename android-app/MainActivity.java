package de.brainhome.personal;
import android.os.Bundle;
import com.getcapacitor.BridgeActivity;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowInsetsCompat;
public class MainActivity extends BridgeActivity {
 @Override public void onCreate(Bundle state){registerPlugin(CalendarAuthPlugin.class);registerPlugin(SaveExportPlugin.class);super.onCreate(state);android.view.View web=getBridge().getWebView();ViewCompat.setOnApplyWindowInsetsListener(web,(v,insets)->{androidx.core.graphics.Insets bars=insets.getInsets(WindowInsetsCompat.Type.systemBars()|WindowInsetsCompat.Type.displayCutout());v.setPadding(bars.left,bars.top,bars.right,bars.bottom);return insets;});ViewCompat.requestApplyInsets(web);}
}
