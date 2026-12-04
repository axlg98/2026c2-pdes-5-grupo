import { Router } from 'express';
import { db } from '../db/connection.js';
import {createFavoritoController} from '../controllers/favoritoController.js';
import { requireRol } from '../middlewares/requireRol.js';
import { ROLES } from '../constants/roles.js';

const createFavoritoRouter = (database = db) => {
    const router = Router();
    const {guardarFavorito,obtenerPaquetes,modificarFavoritos,obtenerMisFavoritos,listarResenas,quitarFavorito} = createFavoritoController(database);

    router.post('/',guardarFavorito);
    router.get('/paquetes', obtenerPaquetes);
    router.get('/resenas', requireRol(ROLES.ADMIN), listarResenas);
    router.get('/',obtenerMisFavoritos);
    router.put('/:favorito_id',modificarFavoritos);
    router.delete('/:favorito_id',quitarFavorito);

    return router;
}

export default createFavoritoRouter;