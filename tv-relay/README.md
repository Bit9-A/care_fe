# SIGMED TV LAN Relay (SQLite Offline)

Servicio liviano sin dependencias externas (solo Python 3 estándar + SQLite) pensado para correr en la **PC local de Control de Citas** como respaldo cuando falla internet.

## Qué hace
- Mantiene una base de datos SQLite (`relay.db`) con el último estado de las pantallas TV vinculadas.
- Si se cae internet, responde los snapshots desde SQLite en la red local (`http://<IP-PC-LOCAL>:8787`) para que los televisores sigan mostrando y cantando turnos.
- Recibe llamados offline (`POST /api/relay/call-next/`) y los sincroniza contra el servidor central al regresar internet.

## Cómo ejecutarlo en la PC de Control de Citas
```bash
python3 relay.py --upstream https://sigmed-tachira.site --port 8787
```

Luego, en cada televisor (o APK **SIGMED TV**), entra a **Opciones de pantalla** (5 toques en el logo / 5 veces botón OK) e ingresa en **IP / URL local de respaldo**:
```text
http://192.168.1.50:8787
```
*(reemplazando `192.168.1.50` por la IP local de la PC de Control de Citas).*
