# Prueba manual — receta guiada (SPNS)

Checklist para validar el asistente de recetas con un médico antes de darlo por
bueno. Toma unos 10 minutos y no necesita crear datos nuevos: se puede probar
en cualquier paciente que ya tenga un episodio abierto.

## Antes de empezar

- Sitio: `https://sigmed-tachira.site` (o el servidor local).
- Entrar como personal de salud y abrir un paciente con episodio.
- Ir a la pestaña de recetas: `.../encounter/<id>/questionnaire/medication_request`.
- Tener a mano un cronómetro: el objetivo es **menos de 90 segundos** para 5
  medicamentos.

## Casos

### 1. Agregar un medicamento nuevo

1. Tocar **Agregar medicamento**.
2. Escribir `amox` y elegir **Amoxicilina**.
3. Elegir **1 tableta**, **Cada 8 horas**, **7 días**.
4. Tocar **Revisar**.

✅ Esperado: el paso 3 muestra "1 tableta · cada 8 horas · 7 días",
**Agregar a la receta** está activo y, al confirmar, aparece una tarjeta con ese
resumen.

❌ Si algo falla: el botón **Revisar** queda gris cuando falta dosis, frecuencia
o duración (es a propósito); revisar que los tres estén elegidos.

### 2. Repetir un medicamento reciente

1. Abrir **Agregar medicamento** en un paciente con recetas anteriores.
2. En **Usados recientemente**, tocar un medicamento.

✅ Esperado: se agrega en un solo toque, con la dosis, frecuencia, duración y
nota de la última vez. Se puede editar desde la tarjeta.

### 3. Usar la última receta completa

1. Abrir **Agregar medicamento**.
2. Tocar **Usar la última receta (N medicamentos)**.

✅ Esperado: se agregan todos los fármacos de la prescripción más reciente. El
botón solo aparece cuando esa receta tiene 2 o más medicamentos.

### 4. Editar y quitar desde la tarjeta

1. Tocar **Editar** en una tarjeta y cambiar la frecuencia.
2. Confirmar.
3. Tocar **Quitar** en otra tarjeta y confirmar el diálogo.

✅ Esperado: la tarjeta editada muestra la nueva pauta; la quitada desaparece de
la lista (si el medicamento ya existía en el servidor, queda como
`entered_in_error` internamente, pero no se ve).

### 5. Modo avanzado

1. Tocar **Modo avanzado**.
2. Cargar **Vía** (por ejemplo, oral) y **Sitio** en un medicamento.
3. Tocar **Volver al modo simple**.

✅ Esperado: la tabla completa funciona como antes y la preferencia se recuerda
al recargar la página. Un medicamento con varios pasos de dosis (reducción)
abre el modo avanzado solo, porque el asistente maneja una sola pauta.

### 6. Teclado y lector de pantalla

1. Con el asistente abierto, usar **Tab** para recorrer y **Enter** para elegir.
2. Al pasar de un paso a otro, escuchar (o mirar) el anuncio.

✅ Esperado: el foco se mueve a los botones, un chip se activa con **Enter**, y
al cambiar de paso el foco vuelve al título ("Paso 2 de 3: Cómo se toma") para
que el lector anuncie el paso nuevo.

### 7. Pantallas

- **1366×768** (portátil del consultorio): cabecera y pie fijos, sin scroll
  horizontal.
- **390×844** (tablet/teléfono): el stepper se resume a "Paso N de 3" y los
  botones quedan a lo ancho, con área táctil de 48 px.

## Si hay que apagar el asistente

Sin tocar código: en el `.env` del frontend,

```
REACT_SIMPLIFIED_PRESCRIPTIONS=false
```

y volver a compilar (`npm run deploy:all`). Vuelve la tabla de siempre.

## Pendiente de automatizar

El test E2E con Playwright necesita un paciente con episodio y una receta previa
en la base de pruebas; el seed actual no crea pacientes a propósito. Cuando se
arme ese fixture, el flujo de los casos 1, 2 y 3 es el primero a cubrir.
