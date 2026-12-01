package de.brainhome.personal;
import android.app.Activity;
import android.content.Intent;
import android.os.Bundle;
import com.google.android.gms.auth.api.identity.Identity;
import com.google.android.gms.auth.api.identity.AuthorizationRequest;
import com.google.android.gms.auth.api.identity.AuthorizationResult;
import com.google.android.gms.common.api.Scope;
import java.util.Collections;
public class CalendarAuthActivity extends Activity {
 @Override public void onCreate(Bundle state) { super.onCreate(state); if(state!=null)return;
  AuthorizationRequest request=AuthorizationRequest.builder().setRequestedScopes(Collections.singletonList(new Scope("https://www.googleapis.com/auth/calendar.readonly"))).build();
  Identity.getAuthorizationClient(this).authorize(request).addOnSuccessListener(result->{
   if(result.hasResolution()){try{startIntentSenderForResult(result.getPendingIntent().getIntentSender(),42,null,0,0,0);}catch(Exception e){fail(e.toString());}}
   else complete(result);
  }).addOnFailureListener(e->fail(e.toString()));
 }
 @Override protected void onActivityResult(int request,int result,Intent data){super.onActivityResult(request,result,data);if(request!=42)return;if(result!=RESULT_OK){fail("Google-Anmeldung abgebrochen");return;}try{complete(Identity.getAuthorizationClient(this).getAuthorizationResultFromIntent(data));}catch(Exception e){fail(e.toString());}}
 private void complete(AuthorizationResult result){String token=result.getAccessToken();if(token==null||token.isEmpty()){fail("Google lieferte keinen Zugriffstoken");return;}setResult(RESULT_OK,new Intent().putExtra("token",token));finish();}
 private void fail(String message){setResult(RESULT_CANCELED,new Intent().putExtra("error",message));finish();}
}
