import { Navigate } from 'react-router-dom';
import { useSession } from '../features/auth/session-context';
import { ProfileForm } from '../features/profile/ProfileForm';
import { useProfile } from '../features/profile/use-profile';
import { PageHeader } from '../components/PageHeader';

/** La ayuda «?» de Mi perfil (docs/PANTALLAS.md, regla 8). */
const PROFILE_HELP = (
  <>
    <p>
      Sus datos solo los cambia usted. El correo sirve para entrar y para recuperar la contraseña si
      la olvida.
    </p>
    <p>
      Los usuarios del negocio y sus permisos se administran en Configuración › Usuarios, si su rol
      lo permite.
    </p>
  </>
);

/**
 * Perfil del usuario: nombre, correo y contraseña (HU-14). Requiere sesión.
 * Con una contraseña temporal es la única pantalla disponible hasta cambiarla.
 */
export function ProfilePage() {
  const { phase, profile, loadError, reload, save } = useProfile();
  const { user } = useSession();

  if (phase === 'unauthenticated') {
    return (
      <Navigate
        to="/login"
        replace
        state={{ notice: 'Inicie sesión para ver y editar su perfil.' }}
      />
    );
  }

  return (
    <>
      <PageHeader icon="user" title="Mi perfil" help={PROFILE_HELP}>
        Mantenga actualizados su nombre, su correo y su contraseña.
      </PageHeader>

      {user.mustChangePassword ? (
        <div className="alert alert--warning" role="alert">
          Está usando una contraseña temporal. Para continuar, cree su propia contraseña: escriba la
          nueva, confírmela y ponga la temporal en «Contraseña actual».
        </div>
      ) : null}

      {phase === 'loading' ? (
        <p className="muted" role="status">
          Cargando perfil…
        </p>
      ) : null}

      {phase === 'error' ? (
        <div className="alert alert--error" role="alert">
          {loadError}{' '}
          <button type="button" className="button" onClick={() => void reload()}>
            Reintentar
          </button>
        </div>
      ) : null}

      {phase === 'ready' && profile !== null ? (
        <ProfileForm profile={profile} save={save} mustChangePassword={user.mustChangePassword} />
      ) : null}
    </>
  );
}
