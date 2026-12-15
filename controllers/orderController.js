const Order = require("../models/Order");
const Product = require("../models/Product");
const Cart = require("../models/Cart");

const placeOrder = async (req, res) => {
  try {
    const { userName, products } = req.body;

    if (!userName) {
      return res.status(400).json({ message: "userName is required" });
    }

    let itemsToOrder = products;
    let fromCart = false;

    if (!Array.isArray(itemsToOrder) || itemsToOrder.length === 0) {
      const cartItems = await Cart.find({ userName });
      if (cartItems.length === 0) {
        return res
          .status(400)
          .json({ message: "No products provided and cart is empty" });
      }
      itemsToOrder = cartItems.map((item) => ({
        productId: item.productId,
        quantity: item.quantity,
      }));
      fromCart = true;
    }

    const orderItems = [];
    let totalAmount = 0;
    const productUpdates = [];

    for (const item of itemsToOrder) {
      if (!item.productId || !item.quantity || item.quantity <= 0) {
        return res.status(400).json({
          message: "Each item must have a valid productId and quantity > 0",
        });
      }

      const product = await Product.findById(item.productId);
      if (!product) {
        return res
          .status(404)
          .json({ message: `Product not found: ${item.productId}` });
      }

      if (product.stock < item.quantity) {
        return res.status(400).json({
          message: `Insufficient stock for ${product.productName}. Available: ${product.stock}`,
        });
      }

      totalAmount += product.price * item.quantity;
      orderItems.push({
        productId: product._id,
        productName: product.productName,
        price: product.price,
        quantity: item.quantity,
      });
      productUpdates.push({ product, quantity: item.quantity });
    }

    for (const { product, quantity } of productUpdates) {
      product.stock -= quantity;
      await product.save();
    }

    const order = await Order.create({
      userName,
      products: orderItems,
      totalAmount,
      orderStatus: "Placed",
    });

    if (fromCart) {
      await Cart.deleteMany({ userName });
    }

    res.status(201).json(order);
  } catch (error) {
    res.status(400).json({ message: error.message });
  }
};

const getAllOrders = async (req, res) => {
  try {
    const orders = await Order.find().sort({ orderDate: -1 });
    res.status(200).json(orders);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

const getOrderById = async (req, res) => {
  try {
    const order = await Order.findById(req.params.id);
    if (!order) {
      return res.status(404).json({ message: "Order not found" });
    }
    res.status(200).json(order);
  } catch (error) {
    res.status(400).json({ message: "Invalid order ID" });
  }
};

const updateOrderStatus = async (req, res) => {
  try {
    const { orderStatus } = req.body;
    const allowedStatuses = ["Shipped", "Delivered"];

    if (!allowedStatuses.includes(orderStatus)) {
      return res.status(400).json({
        message: "Order status can only be updated to Shipped or Delivered",
      });
    }

    const order = await Order.findByIdAndUpdate(
      req.params.id,
      { orderStatus },
      { new: true, runValidators: true }
    );

    if (!order) {
      return res.status(404).json({ message: "Order not found" });
    }

    res.status(200).json(order);
  } catch (error) {
    res.status(400).json({ message: error.message });
  }
};

module.exports = {
  placeOrder,
  getAllOrders,
  getOrderById,
  updateOrderStatus,
};
