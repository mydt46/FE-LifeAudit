FROM nginx:alpine
# Copy toàn bộ file trong thư mục hiện tại vào thư mục gốc của Nginx
COPY . /usr/share/nginx/html