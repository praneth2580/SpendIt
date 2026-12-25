package com.spendt.app;

import android.content.Context;
import android.print.PrintAttributes;
import android.print.PrintDocumentAdapter;
import android.print.PrintManager;
import android.webkit.WebView;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/**
 * Prints the page that is showing, using the page's print styles. Android's print screen has
 * "Save as PDF", which is how reports are saved; the WebView itself can't open it.
 */
@CapacitorPlugin(name = "Print")
public class PrintPlugin extends Plugin {

    @PluginMethod
    public void print(PluginCall call) {
        String name = call.getString("name", "SpendIt");
        getActivity().runOnUiThread(() -> {
            PrintManager printer = (PrintManager) getActivity().getSystemService(Context.PRINT_SERVICE);
            if (printer == null) {
                call.reject("Printing isn't available on this phone");
                return;
            }
            WebView webView = getBridge().getWebView();
            PrintDocumentAdapter adapter = webView.createPrintDocumentAdapter(name);
            PrintAttributes attributes = new PrintAttributes.Builder()
                .setMediaSize(PrintAttributes.MediaSize.ISO_A4)
                .build();
            printer.print(name, adapter, attributes);
            call.resolve();
        });
    }
}
