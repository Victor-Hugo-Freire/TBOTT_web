import { lazy, Suspense } from 'react'
import { Navigate, Route, Routes } from 'react-router-dom'
import Inicial from '../pages/Inicial/Inicial.jsx'
import MenuPrincipal from '../pages/MenuPrincipal/MenuPrincipal.jsx'
import Opcoes from '../pages/Opcoes/Opcoes.jsx'
import SessaoPersonagem from '../pages/sessaoPersonagem/SessaoPersonagem.jsx'
import SalaInicial from '../pages/SalaInicial/SalaInicial.jsx'
import Ranking from '../pages/Ranking/Ranking.jsx'
import Entrar from '../pages/Entrar/Entrar.jsx'
import JogoOnline from '../pages/JogoOnline/JogoOnline.jsx'
import Online from '../pages/Online/Online.jsx'
import SalaDeEspera from '../pages/SalaDeEspera/SalaDeEspera.jsx'
import RotaProtegida from './RotaProtegida.jsx'
import { ROUTES } from './paths.js'

const ZzfxExperimental = import.meta.env.DEV
  ? lazy(() => import('../pages/ZzfxExperimental/ZzfxExperimental.jsx'))
  : null

// Para adicionar uma tela: crie a pasta dela em src/pages (com nome em
// português, como Inicial), coloque o endereço em paths.js e registre a rota aqui.
export default function AppRoutes() {
  return (
    <Routes>
      {/* Telas públicas */}
      <Route path={ROUTES.inicial} element={<Inicial />} />
      <Route path={ROUTES.entrar} element={<Entrar />} />
      {ZzfxExperimental && (
        <Route
          path={ROUTES.zzfxExperimental}
          element={(
            <Suspense fallback={<div>Carregando experimento de áudio...</div>}>
              <ZzfxExperimental />
            </Suspense>
          )}
        />
      )}
      {/* Telas que exigem login: sem sessão, RotaProtegida leva para a tela de entrar */}
      <Route element={<RotaProtegida />}>
        <Route path={ROUTES.menuPrincipal} element={<MenuPrincipal />} />
        <Route path={ROUTES.selecaoPersonagem} element={<SessaoPersonagem />} />
        <Route path={ROUTES.novaPartida} element={<SalaInicial />} />
        <Route path={ROUTES.ranking} element={<Ranking />} />
        <Route path={ROUTES.opcoes} element={<Opcoes />} />
        {/* Co-op online: só em desenvolvimento até a etapa 5 passar (docs/coop-online.md). Sem menu e sem rota no build. */}
        {import.meta.env.DEV && (
          <>
            <Route path={ROUTES.online} element={<Online />} />
            <Route path={ROUTES.salaOnline} element={<SalaDeEspera />} />
            <Route path={ROUTES.jogoOnline} element={<JogoOnline />} />
          </>
        )}
      </Route>
      {/* Endereço desconhecido volta para a tela inicial */}
      <Route path="*" element={<Navigate to={ROUTES.inicial} replace />} />
    </Routes>
  )
}
