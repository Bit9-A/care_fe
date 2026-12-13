from plugs.manager import PlugManager
from plugs.plug import Plug

plugs = [
    Plug(name="indicators", package_name="", version=""),
    # Autenticación de pacientes (correo, PIN y perfil de tótem). Vive en
    # backend/patient_auth; sin esta entrada sus rutas /api/patient_auth/*
    # responden 404 y la app móvil no puede iniciar sesión.
    Plug(name="patient_auth", package_name="", version=""),
]

manager = PlugManager(plugs)
