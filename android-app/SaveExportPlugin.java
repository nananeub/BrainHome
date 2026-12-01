package de.brainhome.personal;
import android.app.Activity;
import android.content.Intent;
import androidx.activity.result.ActivityResult;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.ActivityCallback;
import java.io.*;
@CapacitorPlugin(name="SaveExport")
public class SaveExportPlugin extends Plugin {
 @PluginMethod public void save(PluginCall call){
  String path=call.getString("path", ""), name=call.getString("name", "BrainHome.json");
  try { File root=new File(getContext().getCacheDir(),"exports").getCanonicalFile(); File source=new File(getContext().getCacheDir(),path).getCanonicalFile(); if(!source.getPath().startsWith(root.getPath()+File.separator)||!source.isFile())throw new IOException("Exportdatei fehlt"); }
  catch(Exception e){call.reject(e.getMessage());return;}
  Intent intent=new Intent(Intent.ACTION_CREATE_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType(call.getString("mime","application/octet-stream")).putExtra(Intent.EXTRA_TITLE,name);
  startActivityForResult(call,intent,"saved");
 }
 @ActivityCallback private void saved(PluginCall call,ActivityResult result){
  if(call==null)return; if(result.getResultCode()!=Activity.RESULT_OK||result.getData()==null||result.getData().getData()==null){call.reject("Speichern abgebrochen","CANCELLED");return;}
  try {File root=new File(getContext().getCacheDir(),"exports").getCanonicalFile(); File source=new File(getContext().getCacheDir(),call.getString("path", "")).getCanonicalFile();if(!source.getPath().startsWith(root.getPath()+File.separator))throw new IOException("Ungültiger Pfad");
   try(InputStream in=new FileInputStream(source);OutputStream out=getContext().getContentResolver().openOutputStream(result.getData().getData(),"w")){if(out==null)throw new IOException("Datei nicht beschreibbar");byte[] b=new byte[65536];int n;while((n=in.read(b))!=-1)out.write(b,0,n);}call.resolve();
  }catch(Exception e){call.reject(e.getMessage());}
 }
}
