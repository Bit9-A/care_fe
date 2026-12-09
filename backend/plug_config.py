from plugs.manager import PlugManager
from plugs.plug import Plug

plugs = [
    Plug(name="indicators", package_name="", version=""),
    Plug(name="tv_signage", package_name="", version=""),
]

manager = PlugManager(plugs)
