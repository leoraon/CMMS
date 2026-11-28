import React from 'react';
import { Card, Result, Button } from 'antd';
import { ArrowLeftOutlined, ToolOutlined } from '@ant-design/icons';
import { useNavigate } from 'react-router-dom';

interface ModulePlaceholderProps {
  name: string;
}

export const ModulePlaceholderView: React.FC<ModulePlaceholderProps> = ({ name }) => {
  const navigate = useNavigate();

  return (
    <Card style={{ borderRadius: 10 }}>
      <Result
        icon={<ToolOutlined style={{ color: '#008080' }} />}
        title={name}
        subTitle="Chức năng này đang được phát triển và sẽ sớm ra mắt trong bản cập nhật tiếp theo."
        extra={[
          <Button
            type="primary"
            key="dashboard"
            icon={<ArrowLeftOutlined />}
            onClick={() => navigate('/dashboard')}
            style={{ backgroundColor: '#008080', borderColor: '#008080' }}
          >
            Quay lại Trang chủ
          </Button>,
        ]}
      />
    </Card>
  );
};
