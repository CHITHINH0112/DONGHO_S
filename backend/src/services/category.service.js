import { Category, Product } from '../models/index.js';
import { emitAdminEvent } from './realtime.service.js';

export const getAllCategories = async () => {
  return await Category.findAll({
    include: [
      {
        model: Category,
        as: 'children',
      },
    ],
    where: { parentId: null }, // Lấy danh mục gốc kèm danh mục con
    order: [['name', 'ASC']],
  });
};

export const getCategoryByIdOrSlug = async (identifier) => {
  const isNumber = !isNaN(identifier);
  const where = isNumber ? { id: Number(identifier) } : { slug: identifier };

  return await Category.findOne({
    where,
    include: [
      {
        model: Category,
        as: 'children',
      },
      {
        model: Category,
        as: 'parent',
      },
      {
        model: Product,
        as: 'products',
      },
    ],
  });
};

export const createCategory = async (data) => {
  const cat = await Category.create(data);
  emitAdminEvent({ topic: 'categories', action: 'created', entityId: cat.id });
  return cat;
};

export const updateCategory = async (id, data) => {
  const category = await Category.findByPk(id);
  if (!category) return null;
  await category.update(data);
  emitAdminEvent({ topic: 'categories', action: 'updated', entityId: category.id });
  return category;
};

export const deleteCategory = async (id) => {
  const category = await Category.findByPk(id);
  if (!category) return null;
  await category.destroy();
  emitAdminEvent({ topic: 'categories', action: 'deleted', entityId: Number(id) });
  return true;
};

export default {
  getAllCategories,
  getCategoryByIdOrSlug,
  createCategory,
  updateCategory,
  deleteCategory,
};
