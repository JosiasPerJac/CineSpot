"""CineSpot visual: servidor local y adaptador del simulador real, sin dependencias."""
import argparse
import json
import random
import re
import threading
import time
import webbrowser
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlsplit

from salas import CONFIRMADA
from simulador import SimuladorCineSpot

WEB = Path(__file__).resolve().parent / "web"
NOMBRES = ["Mateo", "Lucía", "Bruno", "Valentina", "Diego", "Camila", "Nicolás", "Sofía", "Gabriel", "Elena", "Tomás", "Isabela"]
ASIENTOS = [f"{fila}{columna}" for fila in "ABCD" for columna in range(1, 4)]
DEFAULTS = {"tipo": "complejo", "usar_lock": True, "hilos": 3,
            "asientos": ASIENTOS, "asiento": "A1", "demora_ms": 100}


def validar_configuracion(datos):
    if not isinstance(datos, dict):
        raise ValueError("La configuración debe ser un objeto JSON.")
    config = {**DEFAULTS, **{k: v for k, v in datos.items() if k in DEFAULTS}}
    for campo, minimo, maximo in (("hilos", 1, 50), ("demora_ms", 0, 2000)):
        valor = config[campo]
        if type(valor) is not int or not minimo <= valor <= maximo:
            raise ValueError(f"{campo} debe ser un entero entre {minimo} y {maximo}.")
    if config["tipo"] not in ("basico", "complejo"):
        raise ValueError("El recurso debe ser básico o complejo.")
    if type(config["usar_lock"]) is not bool:
        raise ValueError("usar_lock debe ser verdadero o falso.")
    asientos = config["asientos"]
    if not isinstance(asientos, list) or not 1 <= len(asientos) <= 120:
        raise ValueError("La sala debe tener entre 1 y 120 asientos.")
    if any(not isinstance(a, str) or not re.fullmatch(r"[A-Z]{1,3}[1-9][0-9]{0,2}", a) for a in asientos):
        raise ValueError("Los asientos deben tener identificadores como A1 o B12.")
    config["asientos"] = list(dict.fromkeys(asientos))
    asiento = config["asiento"]
    if not isinstance(asiento, str) or (asiento != "aleatorio" and not re.fullmatch(r"[A-Z]{1,3}[1-9][0-9]{0,2}", asiento)):
        raise ValueError("El asiento debe tener un identificador válido o ser aleatorio.")
    return config


def _solicitudes(config):
    return [(NOMBRES[i] if i < len(NOMBRES) else f"Persona {i + 1}",
             random.choice(config["asientos"]) if config["asiento"] == "aleatorio" else config["asiento"])
            for i in range(config["hilos"])]


def ejecutar_simulacion(datos, solicitudes=None):
    config = validar_configuracion(datos)
    pedidos = solicitudes if solicitudes is not None else _solicitudes(config)
    orden = []
    registro_lock = threading.Lock()

    def terminado(trabajador):
        with registro_lock:
            orden.append(trabajador.name)

    simulador = SimuladorCineSpot(config["tipo"], config["usar_lock"], pedidos,
                                  config["asientos"], config["demora_ms"] / 1000, terminado)
    inicio = time.perf_counter()
    estado_final = simulador.ejecutar()
    duracion = round((time.perf_counter() - inicio) * 1000, 2)
    resultados = [{"hilo": t.name, "id_hilo": t.id_hilo, "usuario": t.usuario,
                   "asiento": t.id_asiento, "resultado": t.resultado,
                   "antes": t.antes, "despues": t.despues, "orden": orden.index(t.name) + 1}
                  for t in simulador.trabajadores]
    # Esta lectura se realiza después de join(): ningún hilo modifica ya el inventario.
    if config["tipo"] == "basico":
        asientos = [{"id": "A1", "estado": simulador.sala._estado, "usuario": None}]
    else:
        asientos = [{"id": asiento, **registro.copy()} for asiento, registro in simulador.sala._asientos.items()]
    confirmadas = sum(r["resultado"] == CONFIRMADA for r in resultados)
    return {"version": simulador.version, "tipo": config["tipo"], "usar_lock": config["usar_lock"],
            "estado_inicial": simulador.estado_inicial, "estado_final": estado_final,
            "asientos": asientos, "resultados": resultados, "confirmadas": confirmadas,
            "rechazadas": len(resultados) - confirmadas, "carreras": simulador.condiciones_de_carrera(),
            "duracion_ms": duracion, "solicitudes": [{"usuario": t.usuario, "asiento": t.id_asiento}
                                                       for t in simulador.trabajadores]}


def comparar_versiones(datos):
    config = validar_configuracion(datos)
    pedidos = _solicitudes(config)
    versiones = [ejecutar_simulacion({**config, "tipo": tipo, "usar_lock": lock}, pedidos)
                 for tipo in ("basico", "complejo") for lock in (False, True)]
    return {"versiones": versiones}


class CineSpotHandler(SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(WEB), **kwargs)

    def _json(self, status, datos):
        contenido = json.dumps(datos, ensure_ascii=False).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(contenido)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(contenido)

    def do_GET(self):
        ruta = urlsplit(self.path).path
        if ruta == "/api/configuracion":
            self._json(200, {"defaults": DEFAULTS, "nombres": NOMBRES, "asientos": ASIENTOS})
        elif ruta.startswith("/api/"):
            self._json(404, {"error": "Ruta no encontrada."})
        else:
            super().do_GET()

    def do_POST(self):
        ruta = urlsplit(self.path).path
        if ruta not in ("/api/simular", "/api/comparar"):
            self._json(404, {"error": "Ruta no encontrada."})
            return
        if self.headers.get("Content-Type", "").split(";")[0] != "application/json":
            self._json(415, {"error": "Envía la configuración como JSON."})
            return
        try:
            longitud = int(self.headers.get("Content-Length", "0"))
            if not 0 < longitud <= 16384:
                raise ValueError("La solicitud está vacía o es demasiado grande.")
            datos = json.loads(self.rfile.read(longitud))
            resultado = ejecutar_simulacion(datos) if ruta == "/api/simular" else comparar_versiones(datos)
        except (ValueError, UnicodeDecodeError) as error:
            self._json(400, {"error": str(error)})
            return
        self._json(200, resultado)

    def log_message(self, formato, *args):
        # Mantener limpia la terminal de presentación; registrar solamente errores HTTP.
        if args and str(args[1] if len(args) > 1 else "").startswith(("4", "5")):
            super().log_message(formato, *args)


def crear_servidor(host="127.0.0.1", port=8765):
    return ThreadingHTTPServer((host, port), CineSpotHandler)


def main():
    parser = argparse.ArgumentParser(description="Abre la interfaz visual de CineSpot.")
    parser.add_argument("--puerto", type=int, default=8765)
    parser.add_argument("--sin-abrir", action="store_true", help="No abrir automáticamente el navegador.")
    args = parser.parse_args()
    try:
        servidor = crear_servidor(port=args.puerto)
    except OSError as error:
        parser.exit(1, f"No se pudo abrir el puerto {args.puerto}: {error}\nUsa --puerto 8766 para elegir otro.\n")
    url = f"http://127.0.0.1:{servidor.server_port}"
    print(f"\n  CineSpot · Interfaz visual\n  {url}\n\n  Ctrl+C para cerrar.\n", flush=True)
    if not args.sin_abrir:
        webbrowser.open(url)
    try:
        servidor.serve_forever()
    except KeyboardInterrupt:
        print("\nCineSpot cerrado.")
    finally:
        servidor.server_close()


if __name__ == "__main__":
    main()
