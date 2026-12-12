package ve.gob.tachira.salud.pacientes;

import android.Manifest;
import android.bluetooth.BluetoothAdapter;
import android.bluetooth.BluetoothDevice;
import android.bluetooth.BluetoothManager;
import android.bluetooth.BluetoothSocket;
import android.content.Context;
import android.content.pm.PackageManager;
import android.os.Build;
import android.os.Bundle;
import android.util.Base64;
import android.webkit.JavascriptInterface;
import androidx.core.app.ActivityCompat;
import androidx.core.content.ContextCompat;
import com.getcapacitor.BridgeActivity;
import java.io.OutputStream;
import java.util.Set;
import java.util.UUID;
import org.json.JSONArray;
import org.json.JSONObject;

public class MainActivity extends BridgeActivity {
    private static final UUID SPP_UUID = UUID.fromString("00001101-0000-1000-8000-00805F9B34FB");
    private static final int REQ_BT_PERMS = 9401;

    private BluetoothAdapter getBtAdapter() {
        BluetoothManager mgr = (BluetoothManager) getSystemService(Context.BLUETOOTH_SERVICE);
        if (mgr != null && mgr.getAdapter() != null) {
            return mgr.getAdapter();
        }
        return BluetoothAdapter.getDefaultAdapter();
    }

    private void closeQuietly(BluetoothSocket s) {
        if (s != null) {
            try {
                s.close();
            } catch (Exception ignored) {
            }
        }
    }

    private BluetoothSocket connectPrinterSocket(BluetoothDevice device) throws Exception {
        Exception lastError = null;
        BluetoothSocket s = null;

        // 1. Standard secure SPP
        try {
            s = device.createRfcommSocketToServiceRecord(SPP_UUID);
            s.connect();
            return s;
        } catch (Exception e) {
            closeQuietly(s);
            lastError = e;
        }

        // 2. Insecure SPP (common on POS-58 / Xprinter / generic thermal printers)
        try {
            s = device.createInsecureRfcommSocketToServiceRecord(SPP_UUID);
            s.connect();
            return s;
        } catch (Exception e) {
            closeQuietly(s);
            lastError = e;
        }

        // 3. Reflection RFCOMM channel 1 fallback
        try {
            s = (BluetoothSocket) device.getClass()
                .getMethod("createRfcommSocket", int.class)
                .invoke(device, 1);
            s.connect();
            return s;
        } catch (Exception e) {
            closeQuietly(s);
            lastError = e;
        }

        // 4. Reflection insecure RFCOMM channel 1 fallback
        try {
            s = (BluetoothSocket) device.getClass()
                .getMethod("createInsecureRfcommSocket", int.class)
                .invoke(device, 1);
            s.connect();
            return s;
        } catch (Exception e) {
            closeQuietly(s);
            lastError = e;
        }

        throw lastError != null ? lastError : new Exception("No se pudo conectar con la impresora.");
    }

    private boolean hasBtConnectPermission() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            return ContextCompat.checkSelfPermission(this, Manifest.permission.BLUETOOTH_CONNECT)
                == PackageManager.PERMISSION_GRANTED;
        }
        return true;
    }

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        if (this.bridge != null && this.bridge.getWebView() != null) {
            this.bridge.getWebView().addJavascriptInterface(new Object() {
                @JavascriptInterface
                public boolean isSupported() {
                    return getBtAdapter() != null;
                }

                @JavascriptInterface
                public boolean hasPermission() {
                    return hasBtConnectPermission();
                }

                @JavascriptInterface
                public void requestPermission() {
                    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                        runOnUiThread(() -> ActivityCompat.requestPermissions(
                            MainActivity.this,
                            new String[] {
                                Manifest.permission.BLUETOOTH_CONNECT,
                                Manifest.permission.BLUETOOTH_SCAN
                            },
                            REQ_BT_PERMS
                        ));
                    }
                }

                @JavascriptInterface
                public String listBondedDevices() {
                    JSONArray arr = new JSONArray();
                    try {
                        BluetoothAdapter adapter = getBtAdapter();
                        if (adapter == null || !hasBtConnectPermission()) {
                            return arr.toString();
                        }
                        Set<BluetoothDevice> devices = adapter.getBondedDevices();
                        if (devices != null) {
                            for (BluetoothDevice dev : devices) {
                                JSONObject obj = new JSONObject();
                                obj.put("name", dev.getName() != null ? dev.getName() : dev.getAddress());
                                obj.put("address", dev.getAddress());
                                arr.put(obj);
                            }
                        }
                    } catch (Exception ignored) {
                    }
                    return arr.toString();
                }

                @JavascriptInterface
                public String printEscPosBase64(String address, String base64Payload) {
                    BluetoothSocket socket = null;
                    try {
                        BluetoothAdapter adapter = getBtAdapter();
                        if (adapter == null) {
                            return "ERROR:Este dispositivo no tiene Bluetooth.";
                        }
                        if (!adapter.isEnabled()) {
                            return "ERROR:Active el Bluetooth en el dispositivo.";
                        }
                        if (!hasBtConnectPermission()) {
                            return "ERROR:Falta permiso de Bluetooth en Android.";
                        }
                        BluetoothDevice device = adapter.getRemoteDevice(address);
                        if (device == null) {
                            return "ERROR:Impresora Bluetooth no encontrada.";
                        }
                        adapter.cancelDiscovery();
                        socket = connectPrinterSocket(device);
                        byte[] bytes = Base64.decode(base64Payload, Base64.DEFAULT);
                        OutputStream os = socket.getOutputStream();
                        os.write(bytes);
                        os.flush();
                        Thread.sleep(450);
                        return "OK";
                    } catch (Exception e) {
                        String msg = e.getMessage();
                        return "ERROR:" + (msg != null && !msg.isEmpty() ? msg : "No se pudo conectar con la impresora.");
                    } finally {
                        if (socket != null) {
                            try {
                                socket.close();
                            } catch (Exception ignored) {
                            }
                        }
                    }
                }
            }, "SigmedBtPrinter");
        }
    }
}
