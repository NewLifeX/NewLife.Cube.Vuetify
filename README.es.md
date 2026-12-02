# NewLife.Cube.Vuetify - tema Vue 3 + Vuetify 3 + Vite 6 para NewLife.Cube

![Nuget](https://img.shields.io/nuget/v/newlife.cube.vuetify?logo=nuget)
![Nuget (with prereleases)](https://img.shields.io/nuget/vpre/newlife.cube.vuetify?label=dev%20nuget&logo=nuget)
![GitHub License](https://img.shields.io/github/license/NewLifeX/NewLife.Cube.Vuetify?logo=github)

<!-- lang:start -->
🌐 [English](README.md) | [简体中文](README.zh-CN.md) | [繁體中文](README.zh-TW.md) | [Deutsch](README.de.md) | [日本語](README.ja.md) | [Français](README.fr.md) | [Português](README.pt.md) | [Русский](README.ru.md) | [한국어](README.ko.md) | [العربية](README.ar.md)
<!-- lang:end -->

El **tema Vuetify** para la interfaz Web API de tercera generación de Cube (NewLife.Cube), distribuido como paquete NuGet y repositorio independientes. Basado en **Vue 3 + Vuetify 3 + Vite 6**, renderiza listas y formularios guiados por metadatos y sigue la especificación de diseño de temas de Cube.

## Aspectos destacados

- Listo para usar: referencia el paquete NuGet, ejecuta `AddCube` + `UseCube` y la consola integrada queda disponible; no se necesitan archivos front-end físicos.
- Guiado por metadatos: listas, formularios, búsqueda y detalles se renderizan desde `meta`; añadir una entidad no requiere trabajo front-end.
- Núcleo npm compartido: usa `@newlifex/cube` para API, lógica de páginas, mapeo de campos y autenticación; el núcleo es compartido por todos los temas de Cube.
- Cambio de tema: Cube descubre automáticamente los paquetes de tema referenciados; cambia con el ajuste `SpaSkin`.

## Inicio rápido

Referencia `NewLife.Cube` y `NewLife.Cube.Vuetify`, y arranca el host:

```bash
dotnet add package NewLife.Cube
dotnet add package NewLife.Cube.Vuetify
```

```csharp
services.AddCube();

var app = builder.Build();
app.UseCube(app.Environment);
app.MapControllers();
app.Run();
```

## Desarrollo local

Arranca el backend de demostración y el servidor Vite:

```bash
# backend (SQLite, http://localhost:7122)
dotnet run --project CubeDemo/VuetifyCubeDemo.csproj

# frontend (http://localhost:5185)
cd NewLife.Cube.Vuetify/web
pnpm install
pnpm dev
```

### Canal de frontera local

.NET: `dotnet build 魔方Vuetify.slnx -p:UseLocalNewLifeSource=true` usa el código fuente hermano `../NewLife.Cube`. npm: `pnpm link:local` / `pnpm unlink:local` cambia a `../NewLife.Cube/packages/cube` y viceversa.

## Compilación y pruebas

Compila los recursos web, ejecuta las comprobaciones y empaqueta NuGet:

```bash
cd NewLife.Cube.Vuetify/web
pnpm build
pnpm test:unit

dotnet build 魔方Vuetify.slnx -c Release
dotnet pack NewLife.Cube.Vuetify/NewLife.Cube.Vuetify.csproj -c Release -o out
```

## Publicación

CI compila el front-end, incrusta `wwwroot` en la DLL y publica `NewLife.Cube.Vuetify` en NuGet.

## Repositorios relacionados

| Repositorio | Descripción |
| --- | --- |
| [NewLife.Cube](https://github.com/NewLifeX/NewLife.Cube) | Núcleo de Cube, paquete npm `@newlifex/cube` y especificación de temas. |
| [NewLife.Cube.React](https://github.com/NewLifeX/NewLife.Cube.React) | Tema React (React 19 + Ant Design). |
| [NewLife.Cube.Vuetify](https://github.com/NewLifeX/NewLife.Cube.Vuetify) | Tema Vuetify 3. |
| [NewLife.Cube.Soybean](https://github.com/NewLifeX/NewLife.Cube.Soybean) | Tema Soybean Admin. |

## License

MIT
