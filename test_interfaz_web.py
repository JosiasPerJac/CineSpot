"""Contrato de la interfaz HTTP y su conexión con los hilos reales."""
import json
import threading
import unittest
from urllib.error import HTTPError
from urllib.request import Request, urlopen

from interfaz_web import comparar_versiones, crear_servidor, ejecutar_simulacion, validar_configuracion


class ConfiguracionWebTest(unittest.TestCase):
    def test_rechaza_limites_y_tipos_invalidos(self):
        for cambio in ({"hilos": 0}, {"hilos": 51}, {"hilos": True}, {"demora_ms": -1},
                       {"demora_ms": 2001}, {"usar_lock": "false"}, {"tipo": "otro"},
                       {"asientos": []}, {"asientos": ["<script>"]}):
            with self.subTest(cambio=cambio), self.assertRaises(ValueError):
                validar_configuracion(cambio)

    def test_con_bloqueo_confirma_una_reserva_y_guarda_nombres(self):
        resultado = ejecutar_simulacion({"hilos": 3, "usar_lock": True, "demora_ms": 5})
        self.assertEqual(resultado["confirmadas"], 1)
        self.assertEqual(resultado["rechazadas"], 2)
        self.assertEqual(resultado["carreras"], {})
        self.assertEqual({r["usuario"] for r in resultado["resultados"]}, {"Mateo", "Lucía", "Bruno"})
        self.assertTrue(all(r["id_hilo"] for r in resultado["resultados"]))
        self.assertEqual(resultado["asientos"][0]["estado"], 1)

    def test_asiento_inexistente_conserva_inventario(self):
        resultado = ejecutar_simulacion({"asiento": "Z9", "demora_ms": 0})
        self.assertEqual(resultado["confirmadas"], 0)
        self.assertTrue(all(r["resultado"] == "solicitud_invalida" for r in resultado["resultados"]))
        self.assertTrue(all(a["estado"] == 0 for a in resultado["asientos"]))

    def test_comparacion_devuelve_cuatro_modelos_con_mismas_solicitudes(self):
        resultado = comparar_versiones({"hilos": 4, "asiento": "aleatorio", "demora_ms": 5})
        self.assertEqual(len(resultado["versiones"]), 4)
        self.assertEqual(resultado["versiones"][2]["solicitudes"], resultado["versiones"][3]["solicitudes"])
        self.assertEqual({r["asiento"] for r in resultado["versiones"][0]["resultados"]}, {"A1"})
        self.assertEqual(resultado["versiones"][1]["confirmadas"], 1)
        self.assertEqual(resultado["versiones"][3]["carreras"], {})


class ServidorWebTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.server = crear_servidor("127.0.0.1", 0)
        cls.thread = threading.Thread(target=cls.server.serve_forever, daemon=True)
        cls.thread.start()
        cls.url = "http://127.0.0.1:%s" % cls.server.server_port

    @classmethod
    def tearDownClass(cls):
        cls.server.shutdown()
        cls.server.server_close()
        cls.thread.join()

    def test_configuracion_y_post_json(self):
        with urlopen(self.url + "/api/configuracion") as response:
            self.assertEqual(json.load(response)["nombres"][:3], ["Mateo", "Lucía", "Bruno"])
        request = Request(self.url + "/api/simular", data=b'{"demora_ms":0}', headers={"Content-Type": "application/json"})
        with urlopen(request) as response:
            self.assertEqual(json.load(response)["confirmadas"], 1)

    def test_json_malformado_devuelve_400(self):
        request = Request(self.url + "/api/simular", data=b'{', headers={"Content-Type": "application/json"})
        with self.assertRaises(HTTPError) as error:
            urlopen(request)
        self.assertEqual(error.exception.code, 400)

    def test_no_sirve_archivos_del_repositorio(self):
        with self.assertRaises(HTTPError) as error:
            urlopen(self.url + "/../salas.py")
        self.assertEqual(error.exception.code, 404)


if __name__ == "__main__":
    unittest.main()
