// La API de Supabase devuelve como máximo 1000 filas por pedido: esto pide de a
// páginas hasta traer todo. `armarConsulta` tiene que devolver una consulta nueva
// cada vez y con un orden estable (por ejemplo, terminando en `id`).
export async function traerTodas(armarConsulta, tamanio = 1000) {
  const filas = []
  for (let desde = 0; ; desde += tamanio) {
    const { data, error } = await armarConsulta().range(desde, desde + tamanio - 1)
    if (error) throw error
    filas.push(...data)
    if (data.length < tamanio) return filas
  }
}
