/**
 * Utilidades de formateo y validación Módulo 11 para RUT chileno (personas y empresas).
 */

export function limpiarRut(valor: string): string {
  return (valor || "").replace(/[^0-9kK]/g, "").toUpperCase();
}

export function formatearRutChileno(valor: string): string {
  const limpio = limpiarRut(valor);
  if (limpio.length <= 1) return limpio;

  const cuerpo = limpio.slice(0, -1);
  const dv = limpio.slice(-1);
  const cuerpoConPuntos = cuerpo.replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  return `${cuerpoConPuntos}-${dv}`;
}

export function calcularDvRut(cuerpoNumerico: string): string {
  let suma = 0;
  let multiplo = 2;
  for (let i = cuerpoNumerico.length - 1; i >= 0; i--) {
    suma += parseInt(cuerpoNumerico.charAt(i), 10) * multiplo;
    multiplo = multiplo < 7 ? multiplo + 1 : 2;
  }
  const resto = 11 - (suma % 11);
  if (resto === 11) return "0";
  if (resto === 10) return "K";
  return String(resto);
}

export function validarRutChileno(valor: string): { valido: boolean; error?: string; formateado: string } {
  const limpio = limpiarRut(valor);
  if (!limpio) {
    return { valido: false, error: "Debes ingresar un RUT.", formateado: "" };
  }
  if (limpio.length < 7 || limpio.length > 9) {
    return {
      valido: false,
      error: "El RUT debe contener entre 7 y 8 dígitos más su dígito verificador.",
      formateado: formatearRutChileno(limpio),
    };
  }
  const cuerpo = limpio.slice(0, -1);
  const dv = limpio.slice(-1);
  if (!/^\d+$/.test(cuerpo)) {
    return {
      valido: false,
      error: "El cuerpo del RUT solo puede contener números.",
      formateado: formatearRutChileno(limpio),
    };
  }
  const esperado = calcularDvRut(cuerpo);
  if (dv !== esperado) {
    return {
      valido: false,
      error: `RUT inválido: el dígito verificador no coincide (se esperaba '${esperado}').`,
      formateado: formatearRutChileno(limpio),
    };
  }
  return { valido: true, formateado: formatearRutChileno(limpio) };
}
