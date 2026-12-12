all: up

up:
	mkdir -p srcs/backend/backend/uploads/avatars
	docker compose up -d --build

down:
	docker compose down

clean:
	docker compose down -v

fclean: clean
	docker system prune -a --volumes

re: fclean all

.PHONY: up re fclean clean all