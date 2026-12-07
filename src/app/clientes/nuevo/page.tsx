import { redirect } from "next/navigation";

// /clientes/nuevo no es una página: el alta de clientes es el diálogo
// "+ Nuevo cliente" de /clientes. Esta ruta solo redirige a ese flujo
// para que una URL escrita a mano o un marcador viejo no dé 404.
export default function NuevoClienteRedirectPage() {
  redirect("/clientes?new=1");
}
