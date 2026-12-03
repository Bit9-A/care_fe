from plugs.manager import PlugManager
from plugs.plug import Plug

patient_auth_plugin = Plug(
    name="patient_auth",
    package_name="patient_auth",
    version="",
)

plugs = [patient_auth_plugin]

manager = PlugManager(plugs)
