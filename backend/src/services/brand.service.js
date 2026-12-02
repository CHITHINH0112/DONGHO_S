import { Brand, Product } from '../models/index.js';
import { emitAdminEvent } from './realtime.service.js';

export const getAllBrands = async () => {
  return await Brand.findAll({
    include: [
      {
        model: Product,
        as: 'products',
        attributes: ['id', 'name'],
      },
    ],
    order: [['name', 'ASC']],
  });
};

export const getBrandByIdOrSlug = async (identifier) => {
  const isNumber = !isNaN(identifier);
  const where = isNumber ? { id: Number(identifier) } : { slug: identifier };

  return await Brand.findOne({
    where,
    include: [
      {
        model: Product,
        as: 'products',
      },
    ],
  });
};

export const createBrand = async (data) => {
  const brand = await Brand.create(data);
  emitAdminEvent({ topic: 'brands', action: 'created', entityId: brand.id });
  return brand;
};

export const updateBrand = async (id, data) => {
  const brand = await Brand.findByPk(id);
  if (!brand) return null;
  await brand.update(data);
  emitAdminEvent({ topic: 'brands', action: 'updated', entityId: brand.id });
  return brand;
};

export const deleteBrand = async (id) => {
  const brand = await Brand.findByPk(id);
  if (!brand) return null;
  await brand.destroy();
  emitAdminEvent({ topic: 'brands', action: 'deleted', entityId: Number(id) });
  return true;
};

export default {
  getAllBrands,
  getBrandByIdOrSlug,
  createBrand,
  updateBrand,
  deleteBrand,
};
