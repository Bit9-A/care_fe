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
import android.view.InputDevice;
import android.view.KeyEvent;
import android.webkit.JavascriptInterface;
import androidx.core.app.ActivityCompat;
import androidx.core.content.ContextCompat;
import com.getcapacitor.BridgeActivity;
import java.io.OutputStream;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import org.json.JSONArray;
import org.json.JSONObject;

public class MainActivity extends BridgeActivity {
    private static final UUID SPP_UUID = UUID.fromString("00001101-0000-1000-8000-00805F9B34FB");
    private static final int REQ_BT_PERMS = 9401;
    private final ExecutorService btExecutor = Executors.newSingleThreadExecutor();
    private final StringBuilder usbScanBuffer = new StringBuilder();
    private long usbLastKeyAt = 0L;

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

        // 1. Insecure SPP first (fastest and most compatible with thermal printers)
        try {
            s = device.createInsecureRfcommSocketToServiceRecord(SPP_UUID);
            s.connect();
            return s;
        } catch (Exception e) {
            closeQuietly(s);
            lastError = e;
        }

        // 2. Standard secure SPP
        try {
            s = device.createRfcommSocketToServiceRecord(SPP_UUID);
            s.connect();
            return s;
        } catch (Exception e) {
            closeQuietly(s);
            lastError = e;
        }

        // 3. Reflection insecure RFCOMM channel 1 fallback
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

        // 4. Reflection RFCOMM channel 1 fallback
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

        throw lastError != null ? lastError : new Exception("No se pudo conectar con la impresora.");
    }

    private boolean hasBtConnectPermission() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            return ContextCompat.checkSelfPermission(this, Manifest.permission.BLUETOOTH_CONNECT)
                == PackageManager.PERMISSION_GRANTED;
        }
        return true;
    }

    private String executePrintEscPos(String address, String base64Payload) {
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
            if (device.getType() == BluetoothDevice.DEVICE_TYPE_LE) {
                return "ERROR:El dispositivo seleccionado es Bluetooth Low Energy (BLE) y no soporta puerto serial SPP.";
            }
            adapter.cancelDiscovery();
            Thread.sleep(150);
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
            closeQuietly(socket);
        }
    }

    private void emitJsEvent(String eventName, JSONObject detail) {
        if (this.bridge == null || this.bridge.getWebView() == null) {
            return;
        }
        final String js = "window.dispatchEvent(new CustomEvent("
            + JSONObject.quote(eventName)
            + ", { detail: "
            + detail.toString()
            + " }));";
        runOnUiThread(() -> {
            if (this.bridge != null && this.bridge.getWebView() != null) {
                this.bridge.getWebView().evaluateJavascript(js, null);
            }
        });
    }

    @Override
    public boolean dispatchKeyEvent(KeyEvent event) {
        InputDevice dev = event.getDevice();
        boolean isHardwareScanner = dev != null && !dev.isVirtual() && event.getDeviceId() > 0;
        if (isHardwareScanner && event.getAction() == KeyEvent.ACTION_DOWN) {
            long now = System.currentTimeMillis();
            if (now - usbLastKeyAt > 500L) {
                usbScanBuffer.setLength(0);
            }
            usbLastKeyAt = now;

            int keyCode = event.getKeyCode();
            if (keyCode == KeyEvent.KEYCODE_ENTER
                || keyCode == KeyEvent.KEYCODE_NUMPAD_ENTER
                || keyCode == KeyEvent.KEYCODE_TAB) {
                String payload = usbScanBuffer.toString().trim();
                usbScanBuffer.setLength(0);
                if (payload.length() >= 4) {
                    try {
                        JSONObject detail = new JSONObject();
                        detail.put("code", payload);
                        emitJsEvent("sigmed-usb-scan", detail);
                    } catch (Exception ignored) {
                    }
                    return true;
                }
            } else {
                int unicode = event.getUnicodeChar();
                if (unicode >= 32 && unicode != 127) {
                    usbScanBuffer.append((char) unicode);
                }
            }
        }
        return super.dispatchKeyEvent(event);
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
                                int t = dev.getType();
                                String typeLabel = t == BluetoothDevice.DEVICE_TYPE_LE
                                    ? "LE"
                                    : t == BluetoothDevice.DEVICE_TYPE_CLASSIC
                                        ? "CLASSIC"
                                        : t == BluetoothDevice.DEVICE_TYPE_DUAL
                                            ? "DUAL"
                                            : "UNKNOWN";
                                obj.put("type", typeLabel);
                                arr.put(obj);
                            }
                        }
                    } catch (Exception ignored) {
                    }
                    return arr.toString();
                }

                @JavascriptInterface
                public String printEscPosBase64(String address, String base64Payload) {
                    return executePrintEscPos(address, base64Payload);
                }

                @JavascriptInterface
                public void printEscPosBase64Async(String requestId, String address, String base64Payload) {
                    btExecutor.execute(() -> {
                        String res = executePrintEscPos(address, base64Payload);
                        try {
                            JSONObject detail = new JSONObject();
                            detail.put("requestId", requestId);
                            detail.put("ok", "OK".equals(res));
                            if (!"OK".equals(res)) {
                                detail.put("error", res.startsWith("ERROR:") ? res.substring(6) : res);
                            }
                            emitJsEvent("sigmed-bt-print-result", detail);
                        } catch (Exception ignored) {
                        }
                    });
                }
            }, "SigmedBtPrinter");
        }
    }
}
